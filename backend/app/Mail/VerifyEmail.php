<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\URL;

/**
 * The link that confirms a customer's email address (D-021, plan 10b), valid 24 hours from when it is sent. It opens
 * /confirmare-email in the app, which sends it back to the API. In Romanian only (D-030); the job holds the user's id.
 */
class VerifyEmail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [60, 300, 900];

    public bool $deleteWhenMissingModels = true;

    public function __construct(public User $user)
    {
        $this->locale('ro');
        $this->afterCommit();
    }

    public function envelope(): Envelope
    {
        // No name: it is typed at sign-up by whoever gives the address (PR #44 review).
        return new Envelope(to: [new Address($this->user->email)], subject: 'Confirmă adresa de email');
    }

    public function content(): Content
    {
        return new Content(view: 'emails.verify', text: 'emails.verify-text', with: ['link' => $this->link()]);
    }

    /** The app's page with the API's signed values: /confirmare-email?id=…&hash=…&expires=…&signature=… */
    public function link(): string
    {
        $signed = URL::temporarySignedRoute('verification.verify', now()->addHours(24), [
            'id' => $this->user->id,
            'hash' => sha1($this->user->getEmailForVerification()),
        ], absolute: false);
        parse_str((string) parse_url($signed, PHP_URL_QUERY), $query);

        return rtrim((string) config('app.url'), '/').'/confirmare-email?'.http_build_query([
            'id' => $this->user->id,
            'hash' => sha1($this->user->getEmailForVerification()),
            'expires' => $query['expires'],
            'signature' => $query['signature'],
        ]);
    }
}
