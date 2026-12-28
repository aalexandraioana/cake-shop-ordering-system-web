<?php

namespace App\Services;

use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\DayCapacity;
use App\Models\Order;
use App\Models\ShopSetting;
use Carbon\CarbonImmutable;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * Saves what the owner changed in the calendar: the notice (D-008), marked days and capacities (D-009), and what that
 * does to the orders already placed (RescheduleOrders), all or nothing. The owner sees it first: a save that would do
 * anything else is refused, with what it would do now.
 */
class ChangeCalendar
{
    public function __construct(private Feasibility $feasibility, private RescheduleOrders $orders) {}

    /**
     * What saving would do to the orders, as RescheduleOrders::plan gives it. Nothing is saved.
     *
     * @param  array{notice_days?: int, busy_notice_days?: int}  $notice
     * @param  list<array{date: string, busy?: bool, closed?: bool, no_delivery?: bool, capacity?: array<string, int>}>  $days
     * @param  list<array{order: int, date: string}>  $moves  the days the owner chose
     * @return array<string, mixed>
     */
    public function preview(array $notice, array $days, array $moves = []): array
    {
        [$days, $now] = $this->asTheyWouldBe($days);

        return $this->orders->plan($notice, $days, $now, array_column($moves, 'date', 'order'));
    }

    /**
     * What is left out stays as it is; a day sent without any change only has to fit its capacity.
     *
     * @param  array{notice_days?: int, busy_notice_days?: int}  $notice
     * @param  list<array{date: string, busy?: bool, closed?: bool, no_delivery?: bool, capacity?: array<string, int>}>  $days
     * @param  list<array{order: int, date: string}>  $moves  every order that moves, and its day, as the owner saw them
     * @param  list<int>  $pickups  the deliveries that become pickups, as the owner saw them
     * @return array<string, mixed> what was done, or, with "saved" false, what would be done now
     */
    public function change(array $notice, array $days, array $moves = [], array $pickups = []): array
    {
        $done = DB::transaction(function () use ($notice, $days, $moves, $pickups) {
            // An order holds only its production day (PATTERN-003): the day before each is held too, or one could be placed for a day being closed.
            CalendarDay::hold(...array_column($days, 'date'), ...array_map(
                fn (array $day) => CarbonImmutable::parse($day['date'])->subDay()->toDateString(), [...$days, ...$moves],
            ));

            [$days, $now] = $this->asTheyWouldBe($days);
            $plan = $this->orders->plan($notice, $days, $now, array_column($moves, 'date', 'order'), held: true);
            if ($plan['making'] !== [] || $plan['no_date'] !== [] || ! $this->seen($plan, $moves, $pickups)) {
                return null;
            }

            $this->saveDays($days);
            ShopSetting::query()->sole()->update($notice);
            $this->orders->carryOut($plan);

            return ['saved' => true] + $plan;
        });

        // Refused: what saving would do now, with the other free days, looked for once the days are no longer held.
        return $done ?? ['saved' => false] + $this->preview($notice, $days, $moves);
    }

    /** @return array{0: list<array<string, mixed>>, 1: array<string, array<string, mixed>>} each day with all its marks, and as it is now */
    private function asTheyWouldBe(array $days): array
    {
        $dates = array_column($days, 'date');
        $now = $dates === [] ? [] : $this->feasibility->calendar(min($dates), max($dates));

        return [array_map(fn (array $day) => $day + Arr::only($now[$day['date']], ['busy', 'closed', 'no_delivery']), $days), $now];
    }

    /** The owner saw exactly this: the same orders, each on the same day. */
    private function seen(array $plan, array $moves, array $pickups): bool
    {
        $seen = array_column($moves, 'date', 'order');
        $now = [];
        foreach ($plan['moves'] as ['order' => $order, 'date' => $date]) {
            $now[$order->id] = $date;
        }
        $instead = array_map(fn (Order $order) => $order->id, $plan['pickups']);
        sort($pickups);

        // The keys may come in another order.
        return $seen == $now && $pickups === $instead;
    }

    private function saveDays(array $days): void
    {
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
    }
}
