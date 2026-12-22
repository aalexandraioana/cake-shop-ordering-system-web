<?php

namespace App\Models;

use App\Enums\Role;
use App\Mail\VerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;

// role is not fillable: it is set on purpose (forceFill), never from request input.
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => Role::class,
        ];
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class);
    }

    /** Staff never confirm: only a customer orders, so only a customer's address is checked (D-021). */
    public function hasVerifiedEmail(): bool
    {
        return $this->role !== Role::Customer || $this->email_verified_at !== null;
    }

    /** Queued, in the shop's layout and in Romanian, not Laravel's own notification. */
    /** Confirmation links the whole shop sends a day: Brevo's 300 are shared with the order emails (the user, 2026-12-22). */
    public const VERIFY_MAILS_A_DAY = 100;

    /** Queues the confirmation link, unless today's links are used up; says whether it was queued. */
    public function sendEmailVerificationNotification(): bool
    {
        if (RateLimiter::tooManyAttempts(self::verifyMailsKey(), self::VERIFY_MAILS_A_DAY)) {
            return false;
        }
        RateLimiter::hit(self::verifyMailsKey(), 86400);
        Mail::queue(new VerifyEmail($this));

        return true;
    }

    /** Today's count, in the shop's time zone: a new day starts at midnight in Romania. */
    private static function verifyMailsKey(): string
    {
        return 'verify-mails|'.now()->toDateString();
    }

    public function hasRole(Role ...$roles): bool
    {
        return in_array($this->role, $roles, true);
    }
}
