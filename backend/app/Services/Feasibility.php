<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Exceptions\OrderNotFeasible;
use App\Models\Category;
use App\Models\ShopSetting;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Which fulfilment dates the shop can take, decided on the server (AGENTS.md section 4): the notice
 * (D-008), the 60-day horizon (D-026), no Mondays (D-011), closed and no-delivery days (D-008), and
 * each category's capacity on the production day, the day before (D-009). Dates are plain Y-m-d strings
 * in Romanian time (D-029); days are calendar days, both ends inclusive, with no hour cut-off (D-034).
 */
class Feasibility
{
    /** Customers order up to 60 days ahead (D-026). */
    private const HORIZON_DAYS = 60;

    /**
     * Throws when the date is not feasible for these units. Placing an order calls it with the
     * production day locked (PlaceOrder), so the capacity it reads cannot change before the insert.
     *
     * @param  array<string, int>  $units  capacity units per category key
     *
     * @throws OrderNotFeasible
     */
    public function check(string $date, Fulfilment $fulfilment, array $units): void
    {
        $day = CarbonImmutable::parse($date);
        $refusal = $this->refusal($day, $fulfilment, $units, $this->load($day->subDay(), $day));
        if ($refusal === null) {
            return;
        }

        [$reason, $categories] = $refusal;
        $alternatives = $reason === 'full'
            ? array_values(array_filter($this->feasibleDates($fulfilment, $units), fn (string $d) => $d > $day->toDateString()))
            : [];

        throw new OrderNotFeasible($reason, $categories, $alternatives);
    }

    /**
     * Units each category can still take on a production day.
     *
     * @return array<string, int> by category key
     */
    public function remaining(string $productionDate): array
    {
        $day = CarbonImmutable::parse($productionDate);

        return $this->remainingOn($day->toDateString(), $this->load($day, $day));
    }

    /**
     * Every feasible fulfilment date from today to the end of the horizon, in order. Five queries
     * whatever the horizon.
     *
     * @param  array<string, int>  $units  capacity units per category key
     * @return list<string>
     */
    public function feasibleDates(Fulfilment $fulfilment, array $units): array
    {
        $today = today()->toImmutable();
        $context = $this->load($today->subDay(), $today->addDays(self::HORIZON_DAYS));

        $dates = [];
        for ($day = $today; $day->lte($today->addDays(self::HORIZON_DAYS)); $day = $day->addDay()) {
            if ($this->refusal($day, $fulfilment, $units, $context) === null) {
                $dates[] = $day->toDateString();
            }
        }

        return $dates;
    }

    /**
     * @return array{0: string, 1: list<string>}|null the reason and the full categories, or null when feasible
     */
    private function refusal(CarbonImmutable $day, Fulfilment $fulfilment, array $units, array $context): ?array
    {
        $today = today()->toImmutable();
        $date = $day->toDateString();
        $production = $day->subDay()->toDateString();
        $fulfilmentDay = $context['days'][$date] ?? null;
        $productionDay = $context['days'][$production] ?? null;

        $notice = $fulfilmentDay?->is_busy ? $context['settings']->busy_notice_days : $context['settings']->notice_days;
        if ($date < $today->addDays($notice)->toDateString()) {
            return ['too_soon', []];
        }
        if ($date > $today->addDays(self::HORIZON_DAYS)->toDateString()) {
            return ['too_far', []];
        }
        if ($day->isMonday()) {
            return ['monday', []];
        }
        // A closed production day blocks the order even when the fulfilment day is open (D-034).
        if ($fulfilmentDay?->is_closed || $productionDay?->is_closed) {
            return ['closed', []];
        }
        if ($fulfilment === Fulfilment::Delivery && $fulfilmentDay?->is_no_delivery) {
            return ['no_delivery', []];
        }

        $remaining = $this->remainingOn($production, $context);
        $full = array_keys(array_filter($units, fn (int $n, string $key) => $n > 0 && $n > ($remaining[$key] ?? 0), ARRAY_FILTER_USE_BOTH));

        return $full === [] ? null : ['full', $full];
    }

    /** @return array<string, int> by category key */
    private function remainingOn(string $production, array $context): array
    {
        $remaining = [];
        foreach ($context['categories'] as $key => $default) {
            $capacity = $context['capacities'][$production][$key] ?? $default;
            $remaining[$key] = $capacity - ($context['used'][$production][$key] ?? 0);
        }

        return $remaining;
    }

    /** The settings, marked days, capacities and used units from $from to $to, in five queries. */
    private function load(CarbonImmutable $from, CarbonImmutable $to): array
    {
        $range = [$from->toDateString(), $to->toDateString()];

        $capacities = [];
        $rows = DB::table('day_capacities')->join('categories', 'categories.id', '=', 'day_capacities.category_id')
            ->whereBetween('day_capacities.date', $range)->get(['day_capacities.date', 'categories.key', 'day_capacities.capacity']);
        foreach ($rows as $row) {
            $capacities[$row->date][$row->key] = (int) $row->capacity;
        }

        // Every order except a cancelled one uses its production day, simulated ones too (D-034).
        $used = [];
        $rows = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('products', 'products.id', '=', 'order_items.product_id')
            ->join('categories', 'categories.id', '=', 'products.category_id')
            ->where('orders.status', '<>', 'cancelled')
            ->whereBetween('orders.production_date', $range)
            ->groupBy('orders.production_date', 'categories.key')
            ->get(['orders.production_date', 'categories.key', DB::raw('sum(order_items.units) as used')]);
        foreach ($rows as $row) {
            $used[$row->production_date][$row->key] = (int) $row->used;
        }

        return [
            'settings' => ShopSetting::query()->sole(),
            'days' => DB::table('calendar_days')->whereBetween('date', $range)->get()->keyBy('date')->all(),
            'categories' => Category::query()->pluck('default_capacity', 'key')->all(),
            'capacities' => $capacities,
            'used' => $used,
        ];
    }
}
