<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Exceptions\AddressLookupFailed;
use App\Exceptions\InvalidOrderItem;
use App\Exceptions\OrderNotFeasible;
use App\Mail\OrderEmail;
use App\Models\CalendarDay;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

/**
 * Changes a customer's order until midnight before its production day (D-008, D-018); it keeps its number and stays
 * confirmed. A line sent with the "id" it has in the order is that line: left as it was it keeps its price and,
 * on the same day, its ticks; changed it gets today's price and is made again. Everything is saved, or nothing. An order
 * waiting for its customer is confirmed by it: on the proposed day the proposal is accepted, on another declined (D-024).
 */
class ChangeOrder
{
    /** What the customer chooses for a line, apart from its photo. */
    private const OPTIONS = ['product_id', 'weight_g', 'boxes', 'pieces', 'message', 'figurines', 'notes'];

    /** A line has one kind of price: the one it no longer has is emptied. */
    private const NO_PRICE = ['price_per_100g' => null, 'price_per_piece' => null];

    public function __construct(private OrderPricing $pricing, private Feasibility $feasibility, private AddressLookup $addresses) {}

    /**
     * Null when it is too late, or the order is being made.
     *
     * @param  array<string, mixed>  $data  fulfilment, fulfilment_date, address, phone, recipient_name
     * @param  list<array<string, mixed>>  $items  as for PlaceOrder, with "id" and "photo" ("keep" or "new")
     * @param  array<int, UploadedFile>  $photos  checked reference photos, by the position of their cake in $items
     *
     * @throws OrderNotFeasible
     * @throws AddressLookupFailed
     * @throws InvalidOrderItem
     */
    public function change(User $customer, int $id, array $data, array $items, array $photos = []): ?Order
    {
        $seen = $customer->orders()->findOrFail($id);
        if (! $seen->canChange()) {
            return null;
        }
        $fulfilment = Fulfilment::from($data['fulfilment']);
        $date = CarbonImmutable::parse($data['fulfilment_date'])->toDateString();
        // Before anything is written, as in PlaceOrder.
        if ($date < today()->toDateString()) {
            throw new OrderNotFeasible('too_soon', [], []);
        }

        $paths = [];
        $old = [];
        $touched = false;
        try {
            foreach ($photos as $index => $photo) {
                $paths[$index] = $photo->store('reference-photos', 'local')
                    ?: throw new RuntimeException('The reference photo could not be stored.');
            }
            do {
                // Outside the lock: a new street may take seconds. An address left as it was is not looked up again.
                $place = $fulfilment === Fulfilment::Delivery && $data['address'] !== $seen->address
                    ? $this->addresses->inAZone($data['address'], $customer) : null;
                $before = $seen;
                $changed = DB::transaction(function () use ($customer, $id, $data, $items, $fulfilment, $date, $paths, $place, $before, &$seen, &$old, &$touched) {
                    CalendarDay::hold($before->production_date->toDateString(), CarbonImmutable::parse($date)->subDay()->toDateString());
                    // Its lines too: a tick given meanwhile must be seen, or it would stay on a changed product.
                    $seen = $customer->orders()->with(['items' => fn ($lines) => $lines->lockForUpdate()])->lockForUpdate()->findOrFail($id);
                    if (! $seen->canChange() || $this->moved($before, $seen)) {
                        return null;
                    }
                    $old = $seen->items->pluck('reference_photo_path')->filter()->all();

                    return $this->save($seen, $data, $items, $fulfilment, $date, $paths, $place, $touched);
                });
                // Changed in another tab meanwhile: the day held or the address looked up may be the wrong ones.
            } while ($changed === null && $seen->canChange());
        } catch (Throwable $e) {
            Storage::disk('local')->delete($paths);
            throw $e;
        }

        $unused = $changed === null ? $paths : array_diff($old, $changed->items->pluck('reference_photo_path')->all());
        Storage::disk('local')->delete(array_values($unused));
        // The same change sent again saves nothing new: it was written about once (D-013).
        if ($changed !== null && $touched) {
            Mail::queue(new OrderEmail($changed, 'changed'));
        }

        return $changed;
    }

    /**
     * The order's lines as they would be saved: priced, and whether any product is changed, added or removed. A photo
     * is new when it is in $photos or, in the preview, when the line says so.
     *
     * @param  list<array<string, mixed>>  $items
     * @param  list<int>  $photos  the positions of new photos
     * @return array{items: list<array<string, mixed>>, estimate: string, units: array<string, int>, lines: array<int, OrderItem>, kept: array<int, OrderItem>, changed: bool}
     *
     * @throws InvalidOrderItem
     */
    public function quote(Order $order, array $items, array $photos = []): array
    {
        $saved = $order->items->keyBy('id');
        $lines = $kept = [];
        foreach ($items as $index => $item) {
            if (! isset($item['id'])) {
                continue;
            }
            // Pulled, so that a line sent twice is refused the second time.
            $line = $saved->pull($item['id']) ?? throw new InvalidOrderItem($index, 'item_id');
            $lines[$index] = $line;
            $photo = in_array($index, $photos, true) ? 'new' : ($item['photo'] ?? null);
            $samePhoto = $photo === ($line->reference_photo_path === null ? null : 'keep');
            if ($samePhoto && $this->options($item) === $this->options($line->only(self::OPTIONS))) {
                $kept[$index] = $line;
            }
        }

        return $this->pricing->orderEstimate($items, $kept) + [
            'lines' => $lines,
            'kept' => $kept,
            'changed' => count($kept) !== count($items) || $saved->isNotEmpty(),
        ];
    }

    /** $place: the new street, looked up, or null when the address stayed as it was; $touched: whether anything was different from what was saved. */
    private function save(Order $order, array $data, array $items, Fulfilment $fulfilment, string $date, array $paths, ?Geocode $place, bool &$touched): Order
    {
        $geocode = $place?->id;
        $quote = $this->quote($order, $items, array_keys($paths));
        $otherDay = $date !== $order->fulfilment_date->toDateString();
        $delivery = $fulfilment === Fulfilment::Delivery;
        // A new street changes the day's route (plan 15).
        if ($quote['changed'] || $fulfilment !== $order->fulfilment || $otherDay || ($delivery && $geocode !== null && $geocode !== $order->geocode_id)) {
            $street = $delivery ? ($place ?? Geocode::query()->find($order->geocode_id)) : null;
            $this->feasibility->check($date, $fulfilment, $quote['units'], $order->id, $street === null ? null : [$street->lat, $street->lng]);
        }

        $order->closeProposal($otherDay ? 'declined' : 'accepted');
        $order->forceFill([
            'status' => OrderStatus::Confirmed,
            'fulfilment' => $fulfilment,
            'fulfilment_date' => $date,
            'production_date' => CarbonImmutable::parse($date)->subDay()->toDateString(),
            'address' => $delivery ? $data['address'] : null,
            'geocode_id' => $delivery ? ($geocode ?? $order->geocode_id) : null,
            'phone' => $data['phone'],
            'recipient_name' => $data['recipient_name'] ?? null,
            'estimate' => $quote['estimate'],
        ]);
        $touched = $order->isDirty();
        $order->save();

        $touched = $order->items()->whereNotIn('id', array_column($quote['lines'], 'id'))->delete() > 0 || $touched;
        foreach ($items as $index => $item) {
            if (isset($quote['kept'][$index])) {
                continue;
            }
            $line = $quote['lines'][$index] ?? new OrderItem;
            // Only a cake has a photo (D-010).
            $keepsPhoto = ($item['photo'] ?? null) === 'keep' && isset($item['weight_g']);
            // Without its ticks: a changed product is made again as it is now.
            $line->forceFill($this->options($item) + [
                'order_id' => $order->id,
                'reference_photo_path' => $paths[$index] ?? ($keepsPhoto ? $line->reference_photo_path : null),
            ] + OrderItem::NO_TICKS + $quote['items'][$index] + self::NO_PRICE);
            $touched = $line->isDirty() || $touched;
            $line->save();
        }

        if ($otherDay) {
            // Everything is made fresh for the new day.
            $order->items()->update(OrderItem::NO_TICKS);
        }

        return $order->load('items');
    }

    /** @return array<string, mixed> every option, an empty one as null, so that two lines can be compared */
    private function options(array $item): array
    {
        $options = [];
        foreach (self::OPTIONS as $option) {
            $options[$option] = $item[$option] ?? null;
        }

        return ['figurines' => (bool) $options['figurines']] + $options;
    }

    private function moved(Order $before, Order $now): bool
    {
        return $before->production_date->notEqualTo($now->production_date) || $before->address !== $now->address;
    }
}
