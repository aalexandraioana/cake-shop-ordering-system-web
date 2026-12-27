<?php

namespace App\Services;

use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\DayCapacity;
use App\Models\ShopSetting;
use Carbon\CarbonImmutable;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Saves what the owner changed in the calendar: the notice (D-008), marked days and capacities (D-009), all or nothing.
 * No order is moved: a change that would leave orders without their day is refused (D-024, until plan 17).
 */
class ChangeCalendar
{
    public function __construct(private Feasibility $feasibility) {}

    /**
     * The days that orders keep as they are, as Feasibility::calendar gives them; nothing is saved then. Empty when saved.
     *
     * What is left out stays as it is.
     *
     * @param  array{notice_days?: int, busy_notice_days?: int}  $notice
     * @param  list<array{date: string, busy?: bool, closed?: bool, no_delivery?: bool, capacity?: array<string, int>}>  $days
     * @return list<array<string, mixed>>
     */
    public function change(array $notice, array $days): array
    {
        return DB::transaction(function () use ($notice, $days) {
            $refused = $days === [] ? [] : $this->changeDays($days);
            if ($refused === []) {
                ShopSetting::query()->sole()->update($notice);
            }

            return $refused;
        });
    }

    /** @return list<array<string, mixed>> */
    private function changeDays(array $days): array
    {
        $dates = array_column($days, 'date');
        // An order holds only its production day (PATTERN-003): the day before is held too, or one could be placed for a day being closed.
        CalendarDay::hold(...$dates, ...array_map(fn (string $date) => CarbonImmutable::parse($date)->subDay()->toDateString(), $dates));

        $now = $this->feasibility->calendar(min($dates), max($dates));
        $days = array_map(fn (array $day) => $day + Arr::only($now[$day['date']], ['busy', 'closed', 'no_delivery']), $days);
        $refused = array_filter($days, fn (array $day) => $this->leavesOrdersOut($day, $now[$day['date']]));
        if ($refused !== []) {
            return array_values(array_map(fn (array $day) => $now[$day['date']], $refused));
        }

        CalendarDay::query()->upsert(array_map(fn (array $day) => [
            'date' => $day['date'], 'is_busy' => $day['busy'], 'is_closed' => $day['closed'], 'is_no_delivery' => $day['no_delivery'],
        ], $days), ['date'], ['is_busy', 'is_closed', 'is_no_delivery']);

        $categories = Category::query()->pluck('id', 'key');
        $capacities = [];
        foreach ($days as $day) {
            foreach ($day['capacity'] ?? [] as $key => $capacity) {
                $capacities[] = ['date' => $day['date'], 'category_id' => $categories[$key], 'capacity' => $capacity];
            }
        }
        DayCapacity::query()->upsert($capacities, ['date', 'category_id'], ['capacity']);

        return [];
    }

    /** What is already closed, stopped or below what is ordered stays possible: only a change for the worse is refused. */
    private function leavesOrdersOut(array $day, array $now): bool
    {
        if ($day['closed'] && ! $now['closed'] && [...$now['deliveries'], ...$now['pickups'], ...$now['made']] !== []) {
            return true;
        }
        if ($day['no_delivery'] && ! $now['no_delivery'] && $now['deliveries'] !== []) {
            return true;
        }
        foreach ($now['capacity'] as $limit) {
            $wanted = $day['capacity'][$limit['category']] ?? $limit['capacity'];
            if ($wanted < $limit['capacity'] && $wanted < $limit['used']) {
                return true;
            }
        }

        return false;
    }
}
