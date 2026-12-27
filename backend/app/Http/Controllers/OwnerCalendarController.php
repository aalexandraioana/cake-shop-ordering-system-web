<?php

namespace App\Http\Controllers;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\ShopSetting;
use App\Services\ChangeCalendar;
use App\Services\Feasibility;
use App\Services\RescheduleOrders;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

/**
 * The owner's calendar (contract C-010): each day's load and marks, and the notice, saved together with what they do to
 * the orders already placed (D-024). Days are Romanian dates (D-029); past ones are only shown, and a day can be changed
 * up to a year ahead.
 */
class OwnerCalendarController extends Controller
{
    /** The longest range the screen offers, and the most days in one save. */
    private const MAX_DAYS = 62;

    /** Names and phone numbers: never kept by a shared computer's browser. */
    private const NOT_STORED = ['Cache-Control' => 'private, no-store'];

    private const ERROR_CODES = [
        'required' => 'required',
        'days.max' => 'max',
        'present' => 'invalid',
        'array' => 'invalid',
        'list' => 'invalid',
        'in' => 'invalid',
        'date_format' => 'invalid',
        'after_or_equal' => 'invalid',
        'before_or_equal' => 'invalid',
        'distinct' => 'invalid',
        'boolean' => 'invalid',
        'integer' => 'invalid',
        'between' => 'invalid',
    ];

    public function __construct(private Feasibility $feasibility) {}

    /** A month, whole, and the days after it that a range starting in it can reach. */
    public function index(Request $request): JsonResponse
    {
        $today = today()->toImmutable();
        $months = array_map(fn (int $i) => $today->startOfMonth()->addMonths($i)->format('Y-m'), range(0, 12));
        $month = $request->validate(['month' => ['bail', 'nullable', Rule::in($months)]], self::ERROR_CODES)['month'] ?? $months[0];

        $first = $today->parse($month.'-01');
        $end = $first->endOfMonth();
        $reached = min($end->addDays(self::MAX_DAYS - 1)->toDateString(), $this->lastDate());

        return response()->json([
            'month' => $month,
            'today' => $today->toDateString(),
            'last_date' => $this->lastDate(),
            ...$this->notice(),
            'days' => array_values($this->feasibility->calendar($first->toDateString(), max($end->toDateString(), $reached))),
            'waiting' => $this->waiting(),
        ], 200, self::NOT_STORED);
    }

    /** What saving would do to the orders already placed; nothing is saved. */
    public function preview(Request $request, ChangeCalendar $calendar): JsonResponse
    {
        $data = $this->sent($request);

        return response()->json($this->plan($calendar->preview(Arr::only($data, ['notice_days', 'busy_notice_days']), $data['days'], $data['moves'] ?? [])));
    }

    /** Everything is saved, or nothing: a 409 says what saving would do now, which is not what the owner saw. */
    public function update(Request $request, ChangeCalendar $calendar): JsonResponse
    {
        $data = $this->sent($request);
        $plan = $calendar->change(Arr::only($data, ['notice_days', 'busy_notice_days']), $data['days'], $data['moves'] ?? [], $data['pickups'] ?? []);

        $sent = array_column($data['days'], 'date');
        // The days its orders are due on, before and after, each with the one they are made on.
        $due = [
            ...array_column($plan['moves'], 'from'), ...($plan['saved'] ? array_column($plan['moves'], 'date') : []),
            ...array_map(fn (Order $order) => $order->fulfilment_date->toDateString(), [...$plan['pickups'], ...$plan['making'], ...$plan['no_date']]),
        ];
        $touched = [...$due, ...array_map(fn (string $date) => today()->parse($date)->subDay()->toDateString(), $due)];
        if (! $plan['saved']) {
            return response()->json(['message' => 'has_orders', 'days' => $this->days(array_intersect($sent, $touched)), ...$this->plan($plan)], 409);
        }

        return response()->json([
            ...$this->notice(),
            'days' => $this->days([...$sent, ...$touched]),
            // The notice alone touches no order.
            ...($sent === [] ? [] : ['waiting' => $this->waiting()]),
        ], 200, self::NOT_STORED);
    }

    /** The checked change, as both the preview and the save get it. */
    private function sent(Request $request): array
    {
        // Each daily limit goes up to double (D-009); the kinds that share one have no limit of their own.
        $limits = Category::query()->whereNull('capacity_category_id')->pluck('default_capacity', 'key');
        // What is left out stays as it is, so a screen opened before another save does not undo it.
        $notice = ['bail', 'sometimes', 'required', 'integer:strict', 'between:1,60'];
        $mark = ['bail', 'sometimes', 'required', 'boolean:strict'];

        return $request->validate([
            'notice_days' => $notice,
            'busy_notice_days' => $notice,
            'days' => ['bail', 'present', 'array', 'list', 'max:'.self::MAX_DAYS],
            'days.*.date' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:'.today()->toDateString(), 'before_or_equal:'.$this->lastDate(), 'distinct'],
            'days.*.busy' => $mark,
            'days.*.closed' => $mark,
            'days.*.no_delivery' => $mark,
            'days.*.capacity' => ['array:'.$limits->keys()->implode(',')],
            ...$limits->mapWithKeys(fn (int $default, string $key) => ["days.*.capacity.{$key}" => ['bail', 'integer:strict', 'between:1,'.$default * 2]]),
            'moves' => ['array', 'list'],
            'moves.*.order' => ['bail', 'required', 'integer:strict', 'distinct'],
            'moves.*.date' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:'.today()->toDateString(), 'before_or_equal:'.today()->addDays(Feasibility::HORIZON_DAYS)->toDateString()],
            'pickups' => ['array', 'list'],
            'pickups.*' => ['integer:strict'],
        ], self::ERROR_CODES);
    }

    /** @return list<array<string, mixed>> these days as they are now */
    private function days(array $dates): array
    {
        return $dates === [] ? [] : array_values(array_intersect_key($this->feasibility->calendar(min($dates), max($dates)), array_flip($dates)));
    }

    /** RescheduleOrders::plan as the screen gets it. */
    private function plan(array $plan): array
    {
        $about = fn (Order $order) => [
            'order' => $order->id,
            'fulfilment' => $order->fulfilment->value,
            'zone' => $order->geocode?->zone?->name,
            'items' => $order->items->map(fn (OrderItem $item) => ['name' => $item->product->name, 'weight_g' => $item->weight_g, 'boxes' => $item->boxes, 'pieces' => $item->pieces]),
        ];
        $numbers = fn (Order $order) => ['order' => $order->id, 'date' => $order->fulfilment_date->toDateString()];

        return [
            'moves' => array_map(fn (array $move) => $about($move['order']) + [
                'from' => $move['from'],
                'reason' => $move['reason'],
                'date' => $move['date'],
                // A customer answers until midnight before the production day (D-020).
                'options' => array_map(fn (string $date) => ['date' => $date, ...$this->feasibility->hours($date, $move['order']->fulfilment), 'answer_until' => today()->parse($date)->subDays(2)->toDateString()], $move['options']),
            ], $plan['moves']),
            'pickups' => array_map(fn (Order $order) => $about($order) + ['date' => $order->fulfilment_date->toDateString(), ...$this->feasibility->hours($order->fulfilment_date->toDateString(), Fulfilment::Pickup)], $plan['pickups']),
            'making' => array_map($numbers, $plan['making']),
            'no_date' => array_map($numbers, $plan['no_date']),
            'collect' => array_map(fn (array $group) => ['orders' => $group['orders']->count()] + $group, $plan['collect']),
        ];
    }

    /** @return Collection<int, array<string, mixed>> who still has to answer, the soonest first */
    private function waiting(): Collection
    {
        return Order::query()->where('status', OrderStatus::WaitingForCustomer)->with(['user', 'latestProposal'])
            ->orderBy('fulfilment_date')->orderBy('id')->get()->map(fn (Order $order) => [
                'order' => $order->id,
                'name' => $order->user->name,
                'phone' => $order->phone,
                'from' => RescheduleOrders::originalDate($order),
                'date' => $order->fulfilment_date->toDateString(),
                'answer_until' => $order->changeUntil()->toDateString(),
            ]);
    }

    private function lastDate(): string
    {
        return today()->addYearNoOverflow()->toDateString();
    }

    /** @return array{notice_days: int, busy_notice_days: int} */
    private function notice(): array
    {
        return ShopSetting::query()->sole()->only('notice_days', 'busy_notice_days');
    }
}
