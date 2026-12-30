<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Exceptions\OrderNotFeasible;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\ShopSetting;
use App\Support\RoutePlanner;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Which fulfilment dates the shop can take, decided on the server (AGENTS.md section 4): the notice
 * (D-008), the 60-day horizon (D-026), no Mondays (D-011), closed and no-delivery days (D-008), the delivery
 * window's 10 places and a route reaching every stop within 2 hours (D-011, plan 15), and
 * each category's capacity on the production day, the day before (D-009). Dates are plain Y-m-d strings
 * in Romanian time (D-029); days are calendar days, both ends inclusive, with no hour cut-off (D-034).
 */
class Feasibility
{
    /** Customers order up to 60 days ahead (D-026). */
    public const HORIZON_DAYS = 60;

    /** Deliveries in a window, so in a day: each day has one window (D-011). The route is checked too, with the address. */
    private const WINDOW_DELIVERIES = 10;

    /**
     * Throws when the date is not feasible for these units. Placing an order calls it with the
     * production day locked (PlaceOrder), so the capacity it reads cannot change before the insert.
     *
     * @param  array<string, int>  $units  capacity units per category key
     * @param  int|null  $except  an order being changed: its own units and delivery count as free
     * @param  array{0: float, 1: float}|null  $point  a delivery's street [lat, lng]: the day's route must still fit (plan 15)
     *
     * @throws OrderNotFeasible
     */
    public function check(string $date, Fulfilment $fulfilment, array $units, ?int $except = null, ?array $point = null): void
    {
        $day = CarbonImmutable::parse($date);
        $refusal = $this->refusal($day, $fulfilment, $units, $this->load($day->subDay(), $day, $except, $point));
        if ($refusal === null) {
            return;
        }

        [$reason, $categories] = $refusal;
        $alternatives = in_array($reason, ['full', 'window_full'], true)
            ? array_values(array_filter($this->feasibleDates($fulfilment, $units, $except, $point), fn (string $d) => $d > $day->toDateString()))
            : [];

        throw new OrderNotFeasible($reason, $categories, $alternatives);
    }

    /**
     * Units each category can still take on a production day; those that share a limit have the same number.
     *
     * @return array<string, int> by category key
     */
    public function remaining(string $productionDate): array
    {
        $day = CarbonImmutable::parse($productionDate);

        $context = $this->load($day, $day);
        $remaining = $this->remainingOn($day->toDateString(), $context);

        return array_map(fn (string $limit) => $remaining[$limit], $context['limits']);
    }

    /**
     * Units used and the capacity of each daily limit on a production day, as every check counts them.
     *
     * @return array<string, array{used: int, capacity: int}> in menu order, by the key of the category that holds the limit
     */
    public function usage(string $productionDate): array
    {
        $day = CarbonImmutable::parse($productionDate);

        return $this->usageOn($day->toDateString(), $this->load($day, $day));
    }

    /**
     * The same for each day from $from to $to with something made on it, as the owner's reports count it (C-011): without
     * the simulated orders, which use the day's capacity all the same (D-027, D-034).
     *
     * @return array<string, array<string, array{used: int, capacity: int}>> by date, the earliest first
     */
    public function loadByDay(string $from, string $to): array
    {
        $context = $this->load(CarbonImmutable::parse($from), CarbonImmutable::parse($to), simulated: false);
        $dates = array_keys($context['used']);
        sort($dates);

        return array_combine($dates, array_map(fn (string $date) => $this->usageOn($date, $context), $dates));
    }

    /** @return array<string, array{used: int, capacity: int}> */
    private function usageOn(string $date, array $context): array
    {
        $usage = [];
        foreach ($this->remainingOn($date, $context) as $key => $remaining) {
            $used = $context['used'][$date][$key] ?? 0;
            $usage[$key] = ['used' => $used, 'capacity' => $remaining + $used];
        }

        return $usage;
    }

    /**
     * Every day from $from to $to as the owner's calendar shows it (C-010): its marks, its limits, and the numbers of the
     * orders that still need it: delivered or picked up that day, or made that day for the next one.
     *
     * @return array<string, array{date: string, busy: bool, closed: bool, no_delivery: bool, capacity: list<array{category: string, used: int, capacity: int, default: int}>, deliveries: list<int>, pickups: list<int>, made: list<int>}> by date
     */
    public function calendar(string $from, string $to): array
    {
        $first = CarbonImmutable::parse($from);
        $last = CarbonImmutable::parse($to);
        $context = $this->load($first, $last);
        $orders = Order::query()->whereNotIn('status', Order::ENDED)
            ->where(fn ($due) => $due->whereBetween('fulfilment_date', [$from, $to])->orWhereBetween('production_date', [$from, $to]))
            ->orderBy('id')->get(['id', 'fulfilment', 'fulfilment_date', 'production_date']);
        $due = $orders->groupBy([fn (Order $order) => $order->fulfilment_date->toDateString(), fn (Order $order) => $order->fulfilment->value]);
        $made = $orders->groupBy(fn (Order $order) => $order->production_date->toDateString());

        $days = [];
        for ($day = $first; $day->lte($last); $day = $day->addDay()) {
            $date = $day->toDateString();
            $marks = $context['days'][$date] ?? null;
            $capacity = [];
            foreach ($this->remainingOn($date, $context) as $key => $remaining) {
                $used = $context['used'][$date][$key] ?? 0;
                $capacity[] = ['category' => $key, 'used' => $used, 'capacity' => $remaining + $used, 'default' => $context['defaults'][$key]];
            }
            $days[$date] = [
                'date' => $date,
                'busy' => (bool) $marks?->is_busy,
                'closed' => (bool) $marks?->is_closed,
                'no_delivery' => (bool) $marks?->is_no_delivery,
                'capacity' => $capacity,
                'deliveries' => $due->get($date)?->get(Fulfilment::Delivery->value)?->modelKeys() ?? [],
                'pickups' => $due->get($date)?->get(Fulfilment::Pickup->value)?->modelKeys() ?? [],
                'made' => $made->get($date)?->modelKeys() ?? [],
            ];
        }

        return $days;
    }

    /**
     * Every day from today to the end of the horizon: why an order cannot be made for it, or null when it can,
     * and its hours. Six queries whatever the horizon, seven with a delivery's street.
     *
     * @param  array<string, int>  $units  capacity units per category key
     * @param  array{0: float, 1: float}|null  $point  a delivery's street [lat, lng]; the preview has none (C-007)
     * @return list<array{date: string, reason: string|null, from: string|null, to: string|null}>
     */
    public function days(Fulfilment $fulfilment, array $units, ?int $except = null, ?array $point = null): array
    {
        $today = today()->toImmutable();
        $context = $this->load($today->subDay(), $today->addDays(self::HORIZON_DAYS), $except, $point);

        $days = [];
        for ($day = $today; $day->lte($today->addDays(self::HORIZON_DAYS)); $day = $day->addDay()) {
            $date = $day->toDateString();
            $days[] = [
                'date' => $date,
                'reason' => $this->refusal($day, $fulfilment, $units, $context)[0] ?? null,
            ] + $this->hours($date, $fulfilment);
        }

        return $days;
    }

    /**
     * Every feasible fulfilment date from today to the end of the horizon, in order.
     *
     * @param  array<string, int>  $units  capacity units per category key
     * @return list<string>
     */
    public function feasibleDates(Fulfilment $fulfilment, array $units, ?int $except = null, ?array $point = null): array
    {
        return array_column(array_filter($this->days($fulfilment, $units, $except, $point), fn (array $day) => $day['reason'] === null), 'date');
    }

    /**
     * Where orders that must leave their day could go if the calendar were changed (D-024): for each, the feasible day
     * nearest to the one its customer chose, the earlier one on a tie, and every other possible one. They take places from
     * each other: first the ones the owner chose a day for, then in the order placed. A day must leave the customer one to
     * answer. The orders need their items' categories, their street and their latest proposal.
     *
     * @param  Collection<int, Order>  $orders  in the order placed; they no longer count on the days they leave
     * @param  array{notice_days?: int, busy_notice_days?: int}  $notice
     * @param  list<array{date: string, busy: bool, closed: bool, no_delivery: bool, capacity?: array<string, int>}>  $changed
     * @param  array<int, string>  $chosen  by order
     * @param  bool  $options  false while saving: only the screen shows them
     * @return array<int, array{date: string|null, options: list<string>}> by order; no date when none is free
     */
    public function places(Collection $orders, array $notice, array $changed, array $chosen, bool $options = true): array
    {
        $today = today()->toImmutable();
        $last = $today->addDays(self::HORIZON_DAYS);
        $leaving = $orders->modelKeys();
        $context = $this->load($today, $last, $leaving);
        $context['stops'] = $this->stops([$today->toDateString(), $last->toDateString()], $leaving);
        $context['settings']->fill($notice);
        foreach ($changed as $day) {
            $context['days'][$day['date']] = (object) ['is_busy' => $day['busy'], 'is_closed' => $day['closed'], 'is_no_delivery' => $day['no_delivery']];
            $context['capacities'][$day['date']] = ($day['capacity'] ?? []) + ($context['capacities'][$day['date']] ?? []);
        }

        $needs = [];
        foreach ($orders as $order) {
            $needs[$order->id] = [
                'fulfilment' => $order->fulfilment,
                'units' => $order->items->groupBy(fn (OrderItem $item) => $item->product->category->key)->map(fn (Collection $items) => (int) $items->sum('units'))->all(),
                'point' => $order->fulfilment !== Fulfilment::Delivery || $order->geocode === null ? null : [$order->geocode->lat, $order->geocode->lng],
                'wanted' => RescheduleOrders::originalDate($order),
                'leaves' => $order->fulfilment_date->toDateString(),
            ];
        }
        $days = array_map(fn (int $i) => $today->addDays($i)->toDateString(), range(0, self::HORIZON_DAYS));
        // The first day that is made tomorrow: its customer can answer until midnight.
        $days = array_slice($days, 2);
        $free = function (int $id, string $date) use (&$context, $needs, $days): bool {
            $need = $needs[$id];

            return in_array($date, $days, true) && $date !== $need['leaves'] && $date !== $need['wanted']
                && $this->refusal(CarbonImmutable::parse($date), $need['fulfilment'], $need['units'], ['point' => $need['point']] + $context) === null;
        };

        $dates = [];
        [$first, $rest] = collect(array_keys($needs))->partition(fn (int $id) => isset($chosen[$id]) && $free($id, $chosen[$id]));
        foreach ([...$first, ...$rest] as $id) {
            $away = array_combine($days, array_map(fn (string $date) => abs(CarbonImmutable::parse($needs[$id]['wanted'])->diffInDays($date)), $days));
            // The sort keeps equal ones as they are: the earlier day first.
            asort($away);
            $near = [...(isset($chosen[$id]) ? [$chosen[$id]] : []), ...array_keys($away)];
            $dates[$id] = array_find($near, fn (string $date) => $free($id, $date));
            $this->count($context, $needs[$id], $dates[$id], $id, 1);
        }

        if (! $options) {
            return array_map(fn (?string $date) => ['date' => $date, 'options' => []], $dates);
        }

        // What each could be changed to, with all the others where they are now.
        $places = [];
        foreach ($needs as $id => $need) {
            $this->count($context, $need, $dates[$id], $id, -1);
            $places[$id] = ['date' => $dates[$id], 'options' => array_values(array_filter($days, fn (string $date) => $free($id, $date)))];
            $this->count($context, $need, $dates[$id], $id, 1);
        }

        return $places;
    }

    /**
     * The delivery window or the pickup hours of a day (D-011); none on a Monday.
     *
     * @return array{from: string|null, to: string|null}
     */
    public function hours(string $date, Fulfilment $fulfilment): array
    {
        $day = CarbonImmutable::parse($date);
        [$from, $to] = match (true) {
            $day->isMonday() => [null, null],
            $fulfilment === Fulfilment::Delivery => $day->isSunday() ? ['10:00', '13:00'] : ['12:00', '15:00'],
            default => $day->isSunday() ? ['10:00', '14:00'] : ['10:00', '18:00'],
        };

        return ['from' => $from, 'to' => $to];
    }

    /**
     * The first day after this one that the shop is open: an order not collected on its day can be until then (D-020).
     *
     * @param  array<string, bool>  $closed  days as they would be, closed or not
     */
    public function nextOpenDay(string $date, array $closed = []): string
    {
        $day = CarbonImmutable::parse($date)->addDay();
        while (! $this->isOpen($day, $closed)) {
            $day = $day->addDay();
        }

        return $day->toDateString();
    }

    /** The first day whose uncollected orders can still be collected today, or null when the shop is closed today. */
    public function collectableSince(): ?string
    {
        return $this->isOpen(today()->toImmutable()) ? $this->lastOpenDay() : null;
    }

    /** The last day before today that the shop was open. */
    public function lastOpenDay(): string
    {
        $day = today()->toImmutable();
        do {
            $day = $day->subDay();
        } while (! $this->isOpen($day));

        return $day->toDateString();
    }

    /** @param array<string, bool> $closed */
    private function isOpen(CarbonImmutable $day, array $closed = []): bool
    {
        $date = $day->toDateString();

        return ! $day->isMonday() && ! ($closed[$date] ?? CalendarDay::query()->where('date', $date)->where('is_closed', true)->exists());
    }

    /** Adds an order to a day it is not saved on yet ($by 1), or takes it out again (-1). */
    private function count(array &$context, array $need, ?string $date, int $id, int $by): void
    {
        if ($date === null) {
            return;
        }
        $production = CarbonImmutable::parse($date)->subDay()->toDateString();
        foreach ($need['units'] as $key => $units) {
            $limit = $context['limits'][$key];
            $context['used'][$production][$limit] = ($context['used'][$production][$limit] ?? 0) + $by * $units;
        }
        if ($need['fulfilment'] === Fulfilment::Delivery) {
            $context['deliveries'][$date] = ($context['deliveries'][$date] ?? 0) + $by;
            // The saved stops of a day have the keys 0, 1, 2…
            $stop = "order {$id}";
            unset($context['stops'][$date][$stop]);
            if ($by > 0 && $need['point'] !== null) {
                $context['stops'][$date][$stop] = $need['point'];
            }
        }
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
        // Every delivery of a day is made on the same production day, so its lock covers this count too (PATTERN-003).
        if ($fulfilment === Fulfilment::Delivery && ($context['deliveries'][$date] ?? 0) >= self::WINDOW_DELIVERIES) {
            return ['window_full', []];
        }
        // The day's route with this street must reach every stop within 2 hours (D-011); a full route is a full window.
        if ($fulfilment === Fulfilment::Delivery && $context['point'] !== null && ! RoutePlanner::fits([...array_values($context['stops'][$date] ?? []), $context['point']])) {
            return ['window_full', []];
        }

        $remaining = $this->remainingOn($production, $context);
        $needed = [];
        foreach ($units as $key => $n) {
            $needed[$context['limits'][$key]] = ($needed[$context['limits'][$key]] ?? 0) + $n;
        }
        $full = array_keys(array_filter($units, function (int $n, string $key) use ($context, $needed, $remaining) {
            $limit = $context['limits'][$key];

            return $n > 0 && $needed[$limit] > $remaining[$limit];
        }, ARRAY_FILTER_USE_BOTH));

        return $full === [] ? null : ['full', $full];
    }

    /** @return array<string, int> by the key of the category that holds the limit */
    private function remainingOn(string $production, array $context): array
    {
        $remaining = [];
        foreach ($context['defaults'] as $key => $default) {
            $capacity = $context['capacities'][$production][$key] ?? $default;
            $remaining[$key] = $capacity - ($context['used'][$production][$key] ?? 0);
        }

        return $remaining;
    }

    /**
     * The settings, marked days, capacities, used units and deliveries from $from to $to, in six queries; with a street, the stops too.
     *
     * @param  int|list<int>|null  $except  orders that do not count
     * @param  bool  $simulated  false: the used units leave the simulated orders out
     */
    private function load(CarbonImmutable $from, CarbonImmutable $to, int|array|null $except = null, ?array $point = null, bool $simulated = true): array
    {
        $range = [$from->toDateString(), $to->toDateString()];

        $capacities = [];
        $rows = DB::table('day_capacities')->join('categories', 'categories.id', '=', 'day_capacities.category_id')
            ->whereBetween('day_capacities.date', $range)->get(['day_capacities.date', 'categories.key', 'day_capacities.capacity']);
        foreach ($rows as $row) {
            $capacities[$row->date][$row->key] = (int) $row->capacity;
        }

        // Every category and the one whose limit it uses: itself, unless it shares another's (D-009).
        $categories = Category::query()->orderBy('position')->orderBy('id')->get()->keyBy('id');
        $limits = $categories->mapWithKeys(fn (Category $c) => [$c->key => $categories[$c->capacity_category_id ?? $c->id]->key])->all();

        // Every order except a cancelled one uses its production day, simulated ones too (D-034).
        $used = [];
        $rows = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('products', 'products.id', '=', 'order_items.product_id')
            ->join('categories', 'categories.id', '=', 'products.category_id')
            ->where('orders.status', '<>', 'cancelled')
            ->when($except, fn ($orders) => $orders->whereNotIn('orders.id', (array) $except))
            ->when(! $simulated, fn ($orders) => $orders->where('orders.is_simulation', false))
            ->whereBetween('orders.production_date', $range)
            ->groupBy('orders.production_date', 'categories.key')
            ->get(['orders.production_date', 'categories.key', DB::raw('sum(order_items.units) as used')]);
        foreach ($rows as $row) {
            $limit = $limits[$row->key];
            $used[$row->production_date][$limit] = ($used[$row->production_date][$limit] ?? 0) + (int) $row->used;
        }

        return [
            'settings' => ShopSetting::query()->sole(),
            'days' => DB::table('calendar_days')->whereBetween('date', $range)->get()->keyBy('date')->all(),
            'limits' => $limits,
            'defaults' => $categories->whereNull('capacity_category_id')->pluck('default_capacity', 'key')->all(),
            'capacities' => $capacities,
            'used' => $used,
            'deliveries' => DB::table('orders')
                ->where('fulfilment', Fulfilment::Delivery->value)
                ->where('status', '<>', 'cancelled')
                ->when($except, fn ($orders) => $orders->whereNotIn('id', (array) $except))
                ->whereBetween('fulfilment_date', $range)
                ->groupBy('fulfilment_date')
                ->selectRaw('fulfilment_date, count(*) as deliveries')
                ->pluck('deliveries', 'fulfilment_date')
                ->all(),
            'point' => $point,
            'stops' => $point === null ? [] : $this->stops($range, $except),
        ];
    }

    /**
     * Each day's delivery streets, [lat, lng]. A delivery whose street left the cache has no point and is not routed.
     *
     * @return array<string, list<array{0: float, 1: float}>> by fulfilment date
     */
    private function stops(array $range, int|array|null $except): array
    {
        $stops = [];
        $rows = DB::table('orders')->join('geocodes', 'geocodes.id', '=', 'orders.geocode_id')
            ->where('orders.fulfilment', Fulfilment::Delivery->value)
            ->where('orders.status', '<>', 'cancelled')
            ->when($except, fn ($orders) => $orders->whereNotIn('orders.id', (array) $except))
            ->whereBetween('orders.fulfilment_date', $range)
            ->get(['orders.fulfilment_date', 'geocodes.lat', 'geocodes.lng']);
        foreach ($rows as $row) {
            $stops[$row->fulfilment_date][] = [(float) $row->lat, (float) $row->lng];
        }

        return $stops;
    }
}
