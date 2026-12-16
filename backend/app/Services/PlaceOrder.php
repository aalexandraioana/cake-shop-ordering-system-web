<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Exceptions\AddressLookupFailed;
use App\Exceptions\OrderNotFeasible;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use RuntimeException;
use Throwable;

/**
 * Places a customer's order (D-018): prices it, then checks and writes it in one transaction that holds
 * the production day's calendar_days row (PATTERN-003), so two orders for the last unit cannot both pass
 * (T-03). A delivery's address must be in a zone (D-040); reference photos are private files (D-037). The
 * order is confirmed at once (D-020). Emails come in plan 10.
 */
class PlaceOrder
{
    public function __construct(private OrderPricing $pricing, private Feasibility $feasibility, private AddressLookup $addresses) {}

    /**
     * @param  array<string, mixed>  $order  fulfilment, fulfilment_date, address, phone, recipient_name, request_id
     * @param  list<array<string, mixed>>  $items  product_id, weight_g or boxes, message, figurines, notes
     * @param  array<int, UploadedFile>  $photos  checked reference photos, by the position of their cake in $items
     *
     * @throws OrderNotFeasible
     * @throws AddressLookupFailed
     * @throws InvalidArgumentException for no products, an unknown or hidden product, a wrong item, or no fulfilment or date
     */
    public function place(User $customer, array $order, array $items, array $photos = []): Order
    {
        if ($items === []) {
            throw new InvalidArgumentException('no_items');
        }
        $requestId = $order['request_id'] ?? null;
        $already = $this->alreadyPlaced($customer, $requestId);
        if ($already !== null) {
            return $already;
        }

        // Prices are computed outside the lock: they do not depend on the day's load.
        $priced = $this->pricing->orderEstimate($items);

        $fulfilment = Fulfilment::tryFrom((string) ($order['fulfilment'] ?? ''));
        if ($fulfilment === null || ! is_string($order['fulfilment_date'] ?? null)) {
            throw new InvalidArgumentException('order_fields');
        }
        $date = CarbonImmutable::parse($order['fulfilment_date'])->toDateString();
        // Before anything is written: a past day, even one PostgreSQL cannot store, never gets a calendar row.
        if ($date < today()->toDateString()) {
            throw new OrderNotFeasible('too_soon', [], []);
        }
        $production = CarbonImmutable::parse($date)->subDay()->toDateString();

        // Before the transaction: a new street may take seconds to look up.
        $place = $fulfilment === Fulfilment::Delivery ? $this->inAZone((string) ($order['address'] ?? ''), $customer) : null;

        $paths = [];
        try {
            foreach ($photos as $index => $photo) {
                $paths[$index] = $photo->store('reference-photos', 'local')
                    ?: throw new RuntimeException('The reference photo could not be stored.');
            }

            $placed = DB::transaction(function () use ($customer, $order, $items, $priced, $date, $production, $fulfilment, $place, $paths, $requestId) {
                // Lock the production day (PATTERN-003): create its row if the day has none, then hold it.
                $now = now();
                DB::table('calendar_days')->insertOrIgnore(['date' => $production, 'created_at' => $now, 'updated_at' => $now]);
                DB::table('calendar_days')->where('date', $production)->lockForUpdate()->first();

                // The same request may have been placed while this one waited for the lock.
                $already = $this->alreadyPlaced($customer, $requestId);
                if ($already !== null) {
                    return $already;
                }

                $this->feasibility->check($date, $fulfilment, $priced['units']);

                $placed = new Order($order);
                $placed->forceFill([
                    'user_id' => $customer->id,
                    'request_id' => $requestId,
                    'status' => OrderStatus::Confirmed,
                    'fulfilment_date' => $date,
                    'production_date' => $production,
                    'address' => $place === null ? null : $order['address'],
                    'geocode_id' => $place?->id,
                    'estimate' => $priced['estimate'],
                ])->save();

                foreach (array_values($items) as $index => $item) {
                    (new OrderItem($item))->forceFill([
                        'order_id' => $placed->id,
                        'figurines' => (bool) ($item['figurines'] ?? false),
                        'reference_photo_path' => $paths[$index] ?? null,
                    ] + $priced['items'][$index])->save();
                }

                return $placed->load('items');
            });
        } catch (Throwable $e) {
            Storage::disk('local')->delete($paths);
            // The same request, sent at once for another day, waits on another lock and was saved first.
            $already = $e instanceof UniqueConstraintViolationException ? $this->alreadyPlaced($customer, $requestId) : null;

            return $already ?? throw $e;
        }

        if (! $placed->wasRecentlyCreated) {
            Storage::disk('local')->delete($paths);
        }

        return $placed;
    }

    /** The customer's order with this one-time id: a request sent again, because its answer was lost. */
    private function alreadyPlaced(User $customer, ?string $requestId): ?Order
    {
        return $requestId === null ? null : $customer->orders()->with('items')->where('request_id', $requestId)->first();
    }

    /** @throws AddressLookupFailed also when the address is outside every zone (D-011, D-040) */
    private function inAZone(string $address, User $customer): Geocode
    {
        $place = $this->addresses->find($address, $customer->id);

        return $place->zone_id === null ? throw new AddressLookupFailed(AddressLookupFailed::OUTSIDE_ZONE) : $place;
    }
}
