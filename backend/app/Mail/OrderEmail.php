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
use Illuminate\Support\Str;

/**
 * The customer's email about an order: confirmed, changed, cancelled, in production, ready for pickup, on the way or not
 * delivered (D-013, D-017); and, when the owner's calendar changes, another day proposed, no answer to it, a pickup
 * instead of a delivery, or a new last day to collect it (D-024, Q-023), sent by the queue worker through Brevo on the live site (D-023), in Romanian only (D-030).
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

    /**
     * @param  'confirmed'|'changed'|'cancelled'|'in_production'|'ready'|'on_the_way'|'unfulfilled'|'proposal'|'no_answer'|'pickup_instead'|'new_pickup_day'  $kind
     * @param  string|null  $closedDay  for "new_pickup_day": the last day it could be collected, closed now
     */
    public function __construct(public Order $order, public string $kind, public ?string $closedDay = null)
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
                'cancelled', 'no_answer' => "Comanda nr. {$n} a fost anulată",
                'in_production' => "Comanda nr. {$n} e în producție",
                'ready' => "Comanda nr. {$n} e gata de ridicare",
                'on_the_way' => "Comanda nr. {$n} e pe drum",
                'unfulfilled' => "Comanda nr. {$n} nu a putut fi livrată",
                'proposal' => "Comanda nr. {$n}: îți propunem altă zi",
                'pickup_instead' => "Comanda nr. {$n} se ridică de la cofetărie",
                'new_pickup_day' => "Comanda nr. {$n}: altă zi de ridicare",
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
        $underWay = $onTheWay || $failed || in_array($this->kind, ['in_production', 'ready', 'pickup_instead', 'new_pickup_day'], true);
        $proposed = $this->kind === 'proposal';
        $cancelled = in_array($this->kind, ['cancelled', 'no_answer'], true);

        return [
            'cancelled' => $cancelled,
            'title' => match ($this->kind) {
                'changed' => 'Comanda e modificată',
                'cancelled', 'no_answer' => 'Comanda e anulată',
                'in_production' => 'Comanda e în producție',
                'ready' => 'Comanda e gata de ridicare',
                'on_the_way' => 'Comanda e pe drum',
                'unfulfilled' => 'Nu am putut livra comanda',
                'proposal' => 'Îți propunem altă zi',
                'pickup_instead' => 'Comanda se ridică de la cofetărie',
                'new_pickup_day' => 'Altă zi de ridicare',
                default => 'Comanda e confirmată',
            },
            'lead' => match ($this->kind) {
                'changed' => "Bună, {$order->user->name}! Am salvat modificările. Așa arată comanda acum:",
                'cancelled' => "Bună, {$order->user->name}! Am anulat comanda, cum ai cerut. Nu ai nimic de plătit.",
                'in_production' => "Bună, {$order->user->name}! Azi pregătim comanda ta.",
                'ready' => "Bună, {$order->user->name}! Comanda ta te așteaptă la cofetărie.",
                'on_the_way' => "Bună, {$order->user->name}! Curierul a plecat de la cofetărie cu comanda ta.",
                'unfulfilled' => "Bună, {$order->user->name}! Curierul nu a putut preda comanda azi. O poți ridica de la cofetărie după ce se întoarce curierul, până la închidere.",
                'proposal' => "Bună, {$order->user->name}! ".$this->whyNot().' Ne pare rău! Îți propunem ziua de mai jos.',
                'no_answer' => "Bună, {$order->user->name}! Nu am primit un răspuns la ziua propusă, așa că am anulat comanda. Nu ai nimic de plătit.",
                'pickup_instead' => "Bună, {$order->user->name}! ".Str::ucfirst(self::day($order->fulfilment_date)).' nu putem livra. Ne pare rău! Comanda ta e deja în lucru și te așteaptă la cofetărie în aceeași zi.',
                'new_pickup_day' => "Bună, {$order->user->name}! ".$this->closedInstead(),
                default => "Bună, {$order->user->name}! Am primit comanda ta și o pregătim pentru ziua aleasă.",
            },
            'number' => $order->id,
            'whenLabel' => match (true) {
                $onTheWay => 'Ajunge',
                $proposed, $this->kind === 'no_answer' => 'Ziua propusă',
                $failed, ! $delivery => 'Ridicare',
                default => 'Livrare',
            },
            'when' => match (true) {
                $onTheWay => 'azi, '.$this->window($hours),
                $this->kind === 'ready', $this->kind === 'new_pickup_day' => $this->collectWhen($hours['to']),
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
                $this->kind === 'no_answer' => 'Dacă încă o dorești, poți face oricând o comandă nouă.',
                $proposed => 'Poți accepta ziua, alege alta sau anula comanda. '.$pay,
                // A gift is received by somebody else than the customer who reads this.
                $onTheWay && $order->recipient_name !== null => "Plătești la livrare. Ora e estimată: te rugăm să te asiguri că {$order->recipient_name} e la adresă sau răspunde la telefon.",
                $onTheWay => 'Plătești la livrare. Ora e estimată: te rugăm să fii la adresă sau să răspunzi la telefon.',
                $failed => 'Plătești la ridicare. Dacă nu o ridici azi, comanda se încheie.',
                $exact => $pay,
                default => $pay.' Prețul final se stabilește după greutatea reală a tortului și poate varia ușor.',
            },
            'until' => match (true) {
                $cancelled, $underWay => null,
                $proposed => 'Răspunde până '.self::day($order->changeUntil()).', inclusiv. Dacă nu primim un răspuns, comanda se anulează.',
                default => 'O poți modifica sau anula până '.self::day($order->changeUntil()).', inclusiv.',
            },
            // Without an answer by then the order is cancelled, so it stands out.
            'deadline' => $proposed,
            'action' => match (true) {
                $cancelled => 'Vezi catalogul',
                $proposed => 'Răspunde la propunere',
                $underWay => 'Vezi comanda',
                default => 'Vezi comenzile mele',
            },
            'url' => $site.($cancelled ? '/catalog' : '/comenzile-mele'),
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

    /** Why the customer's day is no longer possible: "Joi, 14 ianuarie nu mai putem livra comanda ta." */
    private function whyNot(): string
    {
        $proposal = $this->order->latestProposal;
        $day = self::day($proposal?->original_date ?? $this->order->fulfilment_date);

        return $proposal?->reason === 'no_delivery' ? Str::ucfirst($day).' nu mai putem livra comanda ta.' : "Pentru {$day} nu mai putem pregăti comanda ta.";
    }

    /** "Joi, 7 ianuarie cofetăria e închisă. Dacă nu ajungi azi, comanda ta te așteaptă și vineri." */
    private function closedInstead(): string
    {
        $day = $this->order->fulfilment_date;
        $next = $day->copy()->parse(app(Feasibility::class)->nextOpenDay($day->toDateString()))->locale('ro')->isoFormat('dddd');

        return Str::ucfirst(self::day($day->copy()->parse($this->closedDay ?? $day))).' cofetăria e închisă. '
            .($day->isToday() ? "Dacă nu ajungi azi, comanda ta te așteaptă și {$next}." : "Comanda ta te așteaptă {$next}.");
    }

    /**
     * Today or on the next day the shop is open (D-020): "azi, joi, 10 decembrie, până la 18:00, sau mâine, până la 18:00".
     * After its own day only the next one is left.
     */
    private function collectWhen(?string $closes): string
    {
        $day = $this->order->fulfilment_date;
        $feasibility = app(Feasibility::class);
        $next = $feasibility->nextOpenDay($day->toDateString());
        if ($day->lt(today())) {
            return self::day($day->copy()->parse($next)).', până la '.$feasibility->hours($next, Fulfilment::Pickup)['to'];
        }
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
