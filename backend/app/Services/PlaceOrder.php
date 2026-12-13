<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Exceptions\OrderNotFeasible;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Places a customer's order (D-018): prices it, then checks and writes it in one transaction that holds
 * the production day's calendar_days row (PATTERN-003), so two orders for the last unit cannot both pass
 * (T-03). The order is confirmed at once (D-020). Zone, address check and emails come in later plans.
 */
class PlaceOrder
{
    public function __construct(private OrderPricing $pricing, private Feasibility $feasibility) {}

    /**
     * @param  array<string, mixed>  $order  fulfilment, fulfilment_date, address, phone, recipient_name
     * @param  list<array<string, mixed>>  $items  product_id, weight_g or boxes, message, figurines, notes
     *
     * @throws OrderNotFeasible
     * @throws InvalidArgumentException for no products, an unknown or hidden product, a wrong item, or no fulfilment or date
     */
    public function place(User $customer, array $order, array $items): Order
    {
        if ($items === []) {
            throw new InvalidArgumentException('no_items');
        }

        // Prices are computed outside the lock: they do not depend on the day's load.
        $products = Product::query()->with('category')->whereIn('id', array_column($items, 'product_id'))->get()->keyBy('id');
        $priced = [];
        $units = [];
        $total = 0;
        foreach ($items as $item) {
            $product = $products->get($item['product_id'] ?? null);
            if ($product === null) {
                throw new InvalidArgumentException('product_missing');
            }
            $values = $this->pricing->itemEstimate($product, $item);
            $priced[] = [$item, $values];
            $units[$product->category->key] = ($units[$product->category->key] ?? 0) + $values['units'];
            $total += $this->pricing->bani($values['estimate']);
        }

        $fulfilment = Fulfilment::tryFrom((string) ($order['fulfilment'] ?? ''));
        if ($fulfilment === null || ! is_string($order['fulfilment_date'] ?? null)) {
            throw new InvalidArgumentException('order_fields');
        }
        $date = CarbonImmutable::parse($order['fulfilment_date'])->toDateString();
        $production = CarbonImmutable::parse($date)->subDay()->toDateString();

        return DB::transaction(function () use ($customer, $order, $priced, $units, $total, $date, $production, $fulfilment) {
            // Lock the production day (PATTERN-003): create its row if the day has none, then hold it.
            $now = now();
            DB::table('calendar_days')->insertOrIgnore(['date' => $production, 'created_at' => $now, 'updated_at' => $now]);
            DB::table('calendar_days')->where('date', $production)->lockForUpdate()->first();

            $this->feasibility->check($date, $fulfilment, $units);

            $placed = new Order($order);
            $placed->forceFill([
                'user_id' => $customer->id,
                'status' => OrderStatus::Confirmed,
                'fulfilment_date' => $date,
                'production_date' => $production,
                'estimate' => $this->pricing->lei($total),
            ])->save();

            foreach ($priced as [$item, $values]) {
                (new OrderItem($item))->forceFill(['order_id' => $placed->id] + $values)->save();
            }

            return $placed->load('items');
        });
    }
}
