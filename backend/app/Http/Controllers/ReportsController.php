<?php

namespace App\Http\Controllers;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Services\Feasibility;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * The owner's reports for one month (contract C-011, D-019): orders per product, load per production day and
 * deliveries on time. Cancelled and simulated orders (D-027) count in none of them. Only totals: no personal data.
 */
class ReportsController extends Controller
{
    /** How far back the months go; forward, to the last day customers can order for (D-026). */
    private const MONTHS_BACK = 12;

    public function __construct(private Feasibility $feasibility) {}

    public function index(Request $request): JsonResponse
    {
        $today = today()->toImmutable();
        $months = [];
        for ($month = $today->startOfMonth()->subMonths(self::MONTHS_BACK); $month->lte($today->addDays(Feasibility::HORIZON_DAYS)); $month = $month->addMonth()) {
            $months[] = $month->format('Y-m');
        }
        $month = $request->validate(['month' => ['bail', 'nullable', Rule::in($months)]], ['in' => 'invalid'])['month'] ?? $today->format('Y-m');

        $first = $today->parse($month.'-01');
        $range = [$first->toDateString(), $first->endOfMonth()->toDateString()];

        return response()->json([
            'month' => $month,
            'first_month' => $months[0],
            'last_month' => end($months),
            'products' => $this->products($range),
            'load' => $this->load($range),
            'deliveries' => $this->deliveries($range),
        ]);
    }

    /**
     * What was ordered for these days, the products in the most orders first.
     *
     * @param  array{0: string, 1: string}  $range
     * @return list<array{id: int, name: string, orders: int, weight_g: int|null, boxes: int|null, pieces: int|null}>
     */
    private function products(array $range): array
    {
        $sum = fn (int|string|null $total) => $total === null ? null : (int) $total;

        return $this->counted($range)
            ->join('order_items', 'order_items.order_id', '=', 'orders.id')
            ->join('products', 'products.id', '=', 'order_items.product_id')
            ->groupBy('products.id', 'products.name')
            // The same product twice in an order is one order.
            ->selectRaw('products.id, products.name, count(distinct orders.id) as orders, sum(order_items.weight_g) as weight_g, sum(order_items.boxes) as boxes, sum(order_items.pieces) as pieces')
            ->orderByDesc('orders')->orderBy('products.name')->orderBy('products.id')
            ->get()->map(fn (object $row) => [
                'id' => $row->id,
                'name' => $row->name,
                'orders' => $row->orders,
                'weight_g' => $sum($row->weight_g),
                'boxes' => $sum($row->boxes),
                'pieces' => $sum($row->pieces),
            ])->all();
    }

    /**
     * The days something is made on, each with its limits as on the production board (C-008).
     *
     * @param  array{0: string, 1: string}  $range
     * @return list<array{date: string, capacity: list<array{category: string, used: int, capacity: int}>}>
     */
    private function load(array $range): array
    {
        $days = $this->feasibility->loadByDay(...$range);

        return array_map(fn (string $date) => [
            'date' => $date,
            'capacity' => array_map(fn (string $category) => ['category' => $category] + $days[$date][$category], array_keys($days[$date])),
        ], array_keys($days));
    }

    /**
     * On time is inside the day's window, its last minute included (D-011). A failed delivery (D-017) stays one when it is
     * picked up later; one of a past day that the courier never marked is counted apart, as nobody knows when it arrived.
     *
     * @param  array{0: string, 1: string}  $range
     * @return array{on_time: int, late: int, early: int, failed: int, unmarked: int}
     */
    private function deliveries(array $range): array
    {
        $counts = ['on_time' => 0, 'late' => 0, 'early' => 0, 'failed' => 0, 'unmarked' => 0];
        $deliveries = $this->counted($range)->where('orders.fulfilment', Fulfilment::Delivery->value)
            ->leftJoin('route_stops', 'route_stops.order_id', '=', 'orders.id')
            ->get(['orders.fulfilment_date', 'route_stops.delivered_at', 'route_stops.problem']);

        foreach ($deliveries as $delivery) {
            if ($delivery->delivered_at !== null) {
                $window = $this->feasibility->hours($delivery->fulfilment_date, Fulfilment::Delivery);
                $at = CarbonImmutable::parse($delivery->delivered_at)->format('H:i');
                $counts[$at < $window['from'] ? 'early' : ($at > $window['to'] ? 'late' : 'on_time')]++;
            } elseif ($delivery->problem !== null) {
                $counts['failed']++;
            } elseif ($delivery->fulfilment_date < today()->toDateString()) {
                $counts['unmarked']++;
            }
        }

        return $counts;
    }

    /**
     * The orders the reports count, by the day they are delivered or picked up.
     *
     * @param  array{0: string, 1: string}  $range
     */
    private function counted(array $range): Builder
    {
        return DB::table('orders')->whereBetween('orders.fulfilment_date', $range)
            ->where('orders.status', '<>', OrderStatus::Cancelled->value)->where('orders.is_simulation', false);
    }
}
