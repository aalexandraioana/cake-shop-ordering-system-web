<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\ShopSetting;
use App\Services\ChangeCalendar;
use App\Services\Feasibility;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

/**
 * The owner's calendar (contract C-010): each day's load and marks, and the notice, saved together. Days are Romanian
 * dates (D-029); past ones are only shown, and a day can be changed up to a year ahead.
 */
class OwnerCalendarController extends Controller
{
    /** The longest range the screen offers, and the most days in one save. */
    private const MAX_DAYS = 62;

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
        ]);
    }

    /** Everything is saved, or nothing: a 409 gives the days that orders keep as they are. */
    public function update(Request $request, ChangeCalendar $calendar): JsonResponse
    {
        // Each daily limit goes up to double (D-009); the kinds that share one have no limit of their own.
        $limits = Category::query()->whereNull('capacity_category_id')->pluck('default_capacity', 'key');
        // What is left out stays as it is, so a screen opened before another save does not undo it.
        $notice = ['bail', 'sometimes', 'required', 'integer:strict', 'between:1,60'];
        $mark = ['bail', 'sometimes', 'required', 'boolean:strict'];
        $data = $request->validate([
            'notice_days' => $notice,
            'busy_notice_days' => $notice,
            'days' => ['bail', 'present', 'array', 'list', 'max:'.self::MAX_DAYS],
            'days.*.date' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:'.today()->toDateString(), 'before_or_equal:'.$this->lastDate(), 'distinct'],
            'days.*.busy' => $mark,
            'days.*.closed' => $mark,
            'days.*.no_delivery' => $mark,
            'days.*.capacity' => ['array:'.$limits->keys()->implode(',')],
            ...$limits->mapWithKeys(fn (int $default, string $key) => ["days.*.capacity.{$key}" => ['bail', 'integer:strict', 'between:1,'.$default * 2]]),
        ], self::ERROR_CODES);

        $refused = $calendar->change(Arr::only($data, ['notice_days', 'busy_notice_days']), $data['days']);
        if ($refused !== []) {
            return response()->json(['message' => 'has_orders', 'days' => $refused], 409);
        }

        $dates = array_column($data['days'], 'date');
        $saved = $dates === [] ? [] : array_intersect_key($this->feasibility->calendar(min($dates), max($dates)), array_flip($dates));

        return response()->json([...$this->notice(), 'days' => array_values($saved)]);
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
