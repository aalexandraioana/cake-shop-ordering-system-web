<?php

namespace App\Mail;

use App\Enums\Fulfilment;
use App\Models\Order;
use App\Models\OrderItem;
use App\Services\Feasibility;
use Carbon\CarbonInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * The customer's email about an order: confirmed, changed or cancelled (D-013), sent by the queue worker through
 * Brevo on the live site (D-023), in Romanian only (D-030). The job holds the order's number and the kind; the
 * order, its customer and products are read again when it is sent. Mock: DS-cake-email.
 */
class OrderEmail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    /** A short outage at Brevo is waited out: tried again after 1, 5 and 15 minutes. */
    public int $tries = 4;

    /** @var list<int> */
    public array $backoff = [60, 300, 900];

    /** An order that is gone has nobody to write to. */
    public bool $deleteWhenMissingModels = true;

    /** D-026: where a pickup is collected. */
    public const SHOP = 'Cofetăria Doi Frați, Strada Octav Doicescu nr. 2, Cisnădie';

    /** @param  'confirmed'|'changed'|'cancelled'  $kind */
    public function __construct(public Order $order, public string $kind)
    {
        // Its products are read when it is sent; none travel with the job.
        $this->order = $order->withoutRelations();
        $this->locale('ro');
        // Only an order that was saved is written about.
        $this->afterCommit();
    }

    public function envelope(): Envelope
    {
        $n = $this->order->id;

        return new Envelope(
            to: [new Address($this->order->user->email, $this->order->user->name)],
            subject: match ($this->kind) {
                'changed' => "Comanda nr. {$n} a fost modificată",
                'cancelled' => "Comanda nr. {$n} a fost anulată",
                default => "Comanda nr. {$n} e confirmată",
            },
        );
    }

    public function content(): Content
    {
        return new Content(view: 'emails.order', text: 'emails.order-text', with: $this->facts());
    }

    /** @return array<string, mixed> what the email says, worded and formatted in Romanian */
    private function facts(): array
    {
        $order = $this->order;
        $lines = $order->items()->with('product')->orderBy('id')->get();
        $delivery = $order->fulfilment === Fulfilment::Delivery;
        $hours = app(Feasibility::class)->hours($order->fulfilment_date->toDateString(), $order->fulfilment);
        // An order of pieces only has an exact price (D-012, Q-028).
        $exact = $lines->isNotEmpty() && $lines->every(fn (OrderItem $line) => $line->pieces !== null);
        $site = rtrim((string) config('app.url'), '/');
        $pay = $delivery ? 'Plătești la livrare.' : 'Plătești la ridicare.';

        return [
            'kind' => $this->kind,
            'title' => match ($this->kind) {
                'changed' => 'Comanda e modificată',
                'cancelled' => 'Comanda e anulată',
                default => 'Comanda e confirmată',
            },
            'lead' => match ($this->kind) {
                'changed' => "Bună, {$order->user->name}! Am salvat modificările. Așa arată comanda acum:",
                'cancelled' => "Bună, {$order->user->name}! Am anulat comanda, cum ai cerut. Nu ai nimic de plătit.",
                default => "Bună, {$order->user->name}! Am primit comanda ta și o pregătim pentru ziua aleasă.",
            },
            'number' => $order->id,
            'whenLabel' => $delivery ? 'Livrare' : 'Ridicare',
            'when' => self::day($order->fulfilment_date).($hours['from'] === null ? '' : ", {$hours['from']} – {$hours['to']}"),
            'whereLabel' => $delivery ? 'Adresa' : 'De unde',
            'where' => $delivery ? $order->address : self::SHOP,
            'phone' => $order->phone,
            'recipient' => $order->recipient_name,
            'items' => $lines->map(fn (OrderItem $line) => [
                'name' => $line->product->name.', '.self::amount($line),
                'options' => self::options($line),
                'price' => self::lei($line->estimate),
            ])->all(),
            'totalLabel' => $exact ? 'Total' : 'Total estimat',
            'total' => ($exact ? '' : '≈ ').self::lei($order->estimate),
            'note' => match (true) {
                $this->kind === 'cancelled' => 'Dacă te răzgândești, poți face oricând o comandă nouă.',
                $exact => $pay,
                default => $pay.' Prețul final se stabilește după greutatea reală a tortului și poate varia ușor.',
            },
            'until' => $this->kind === 'cancelled' ? null : 'O poți modifica sau anula până '.self::day($order->changeUntil()).', inclusiv.',
            'action' => $this->kind === 'cancelled' ? 'Vezi catalogul' : 'Vezi comenzile mele',
            'url' => $site.($this->kind === 'cancelled' ? '/catalog' : '/comenzile-mele'),
            'shop' => 'Cofetăria Doi Frați · Strada Octav Doicescu nr. 2, Cisnădie',
        ];
    }

    private static function day(CarbonInterface $date): string
    {
        return $date->copy()->locale('ro')->isoFormat('dddd, D MMMM');
    }

    private static function lei(string $amount): string
    {
        return number_format((float) $amount, 2, ',', '.').' lei';
    }

    /** 2,0 kg; 1 cutie, 2-19 cutii, 20 de cutii; the same for pieces (as the app says them). */
    private static function amount(OrderItem $line): string
    {
        if ($line->weight_g !== null) {
            return number_format($line->weight_g / 1000, 1, ',', '').' kg';
        }
        [$n, $one, $few] = $line->pieces !== null ? [$line->pieces, 'bucată', 'bucăți'] : [$line->boxes, 'cutie', 'cutii'];
        if ($n === 1) {
            return "1 {$one}";
        }

        return $n % 100 >= 1 && $n % 100 <= 19 ? "{$n} {$few}" : "{$n} de {$few}";
    }

    private static function options(OrderItem $line): string
    {
        return implode(' · ', array_filter([
            $line->message === null || $line->message === '' ? null : "mesaj: „{$line->message}”",
            $line->figurines ? 'figurine sau design special' : null,
            $line->reference_photo_path === null ? null : 'cu fotografie',
        ]));
    }
}
