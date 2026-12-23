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
 * The customer's email about an order: confirmed, changed, cancelled, in production, ready for pickup, on the way or not
 * delivered (D-013, D-017), sent by the queue worker through Brevo on the live site (D-023), in Romanian only (D-030).
 * The job holds the order's number and the kind; the order, its customer and products are read again when it is sent.
 * Mock: DS-cake-email.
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

    /** @param  'confirmed'|'changed'|'cancelled'|'in_production'|'ready'|'on_the_way'|'unfulfilled'  $kind */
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
                'in_production' => "Comanda nr. {$n} e în producție",
                'ready' => "Comanda nr. {$n} e gata de ridicare",
                'on_the_way' => "Comanda nr. {$n} e pe drum",
                'unfulfilled' => "Comanda nr. {$n} nu a putut fi livrată",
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
        $onTheWay = $this->kind === 'on_the_way';
        // D-017: not delivered, it can be picked up today until the shop closes.
        $failed = $this->kind === 'unfulfilled';
        // Past the last moment to change it (D-008).
        $underWay = $onTheWay || $failed || in_array($this->kind, ['in_production', 'ready'], true);

        return [
            'kind' => $this->kind,
            'title' => match ($this->kind) {
                'changed' => 'Comanda e modificată',
                'cancelled' => 'Comanda e anulată',
                'in_production' => 'Comanda e în producție',
                'ready' => 'Comanda e gata de ridicare',
                'on_the_way' => 'Comanda e pe drum',
                'unfulfilled' => 'Nu am putut livra comanda',
                default => 'Comanda e confirmată',
            },
            'lead' => match ($this->kind) {
                'changed' => "Bună, {$order->user->name}! Am salvat modificările. Așa arată comanda acum:",
                'cancelled' => "Bună, {$order->user->name}! Am anulat comanda, cum ai cerut. Nu ai nimic de plătit.",
                'in_production' => "Bună, {$order->user->name}! Azi pregătim comanda ta.",
                'ready' => "Bună, {$order->user->name}! Comanda ta te așteaptă la cofetărie.",
                'on_the_way' => "Bună, {$order->user->name}! Curierul a plecat de la cofetărie cu comanda ta.",
                'unfulfilled' => "Bună, {$order->user->name}! Curierul nu a putut preda comanda azi. O poți ridica de la cofetărie după ce se întoarce curierul, până la închidere.",
                default => "Bună, {$order->user->name}! Am primit comanda ta și o pregătim pentru ziua aleasă.",
            },
            'number' => $order->id,
            'whenLabel' => match (true) {
                $onTheWay => 'Ajunge',
                $failed, ! $delivery => 'Ridicare',
                default => 'Livrare',
            },
            'when' => match (true) {
                $onTheWay => 'azi, '.$this->window($hours),
                $this->kind === 'ready' => $this->collectWhen($hours['to']),
                $failed => 'azi, '.self::day($order->fulfilment_date).', până la '.app(Feasibility::class)->hours($order->fulfilment_date->toDateString(), Fulfilment::Pickup)['to'],
                default => self::day($order->fulfilment_date).($hours['from'] === null ? '' : ", {$hours['from']} – {$hours['to']}"),
            },
            'whereLabel' => $delivery && ! $failed ? 'Adresa' : 'De unde',
            'where' => $delivery && ! $failed ? $order->address : self::SHOP,
            'phone' => $failed ? null : $order->phone,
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
                // A gift is received by somebody else than the customer who reads this.
                $onTheWay && $order->recipient_name !== null => "Plătești la livrare. Ora e estimată: te rugăm să te asiguri că {$order->recipient_name} e la adresă sau răspunde la telefon.",
                $onTheWay => 'Plătești la livrare. Ora e estimată: te rugăm să fii la adresă sau să răspunzi la telefon.',
                $failed => 'Plătești la ridicare. Dacă nu o ridici azi, comanda se încheie.',
                $exact => $pay,
                default => $pay.' Prețul final se stabilește după greutatea reală a tortului și poate varia ușor.',
            },
            'until' => $this->kind === 'cancelled' || $underWay ? null : 'O poți modifica sau anula până '.self::day($order->changeUntil()).', inclusiv.',
            'action' => match (true) {
                $this->kind === 'cancelled' => 'Vezi catalogul',
                $underWay => 'Vezi comanda',
                default => 'Vezi comenzile mele',
            },
            'url' => $site.($this->kind === 'cancelled' ? '/catalog' : '/comenzile-mele'),
            'shop' => 'Cofetăria Doi Frați · Strada Octav Doicescu nr. 2, Cisnădie',
        ];
    }

    /**
     * A 30-minute window around the estimate, rounded to 5 minutes (the user, 2026-12-22): "între 12:35 și 13:05". It never
     * starts before the delivery hours, and a street without a point gets those hours (the user, 2026-12-23).
     *
     * @param  array{from: string|null, to: string|null}  $hours
     */
    private function window(array $hours): string
    {
        $eta = $this->order->routeStop?->eta;
        if ($eta === null) {
            return "între {$hours['from']} și {$hours['to']}";
        }
        $middle = $eta->copy()->startOfDay()->addMinutes((int) (round(($eta->hour * 60 + $eta->minute) / 5) * 5));

        $from = $middle->copy()->subMinutes(15);
        $opens = $middle->copy()->setTimeFromTimeString($hours['from']);
        $from = $from->lt($opens) ? $opens : $from;

        return 'între '.$from->format('H:i').' și '.$from->copy()->addMinutes(30)->format('H:i');
    }

    /** Today or on the next day the shop is open (D-020): "azi, joi, 10 decembrie, până la 18:00, sau mâine, până la 18:00". */
    private function collectWhen(?string $closes): string
    {
        $day = $this->order->fulfilment_date;
        $feasibility = app(Feasibility::class);
        $next = $feasibility->nextOpenDay($day->toDateString());
        $name = $next === $day->copy()->addDay()->toDateString() ? 'mâine' : self::day($day->copy()->parse($next));

        return 'azi, '.self::day($day).", până la {$closes}, sau {$name}, până la ".$feasibility->hours($next, Fulfilment::Pickup)['to'];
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
