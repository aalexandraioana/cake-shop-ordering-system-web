<?php

namespace Tests\Feature;

use App\Enums\Fulfilment;
use App\Exceptions\OrderNotFeasible;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Services\Feasibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * M-02, T-04: the server decides which dates are feasible: notice (D-008), the 60-day horizon (D-026),
 * no Mondays (D-011), closed and no-delivery days (D-008), capacity (D-009). Calendar days, both ends
 * inclusive, no hour cut-off (D-034). Today is Wednesday 6 January 2027.
 */
class FeasibilityTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const ONE_CAKE = ['cake' => 1];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
    }

    private function reason(string $date, Fulfilment $fulfilment = Fulfilment::Pickup): ?string
    {
        try {
            app(Feasibility::class)->check($date, $fulfilment, self::ONE_CAKE);

            return null;
        } catch (OrderNotFeasible $e) {
            return $e->reason;
        }
    }

    private function mark(string $date, array $flags): void
    {
        CalendarDay::query()->create(['date' => $date] + $flags);
    }

    public function test_the_notice_is_two_days_and_four_before_a_busy_day(): void
    {
        $this->assertSame('too_soon', $this->reason('2027-01-05'), 'a past date');
        $this->assertSame('too_soon', $this->reason('2027-01-06'));
        $this->assertSame('too_soon', $this->reason('2027-01-07'));
        $this->assertNull($this->reason('2027-01-08'), 'today + 2 days is the first feasible date');

        $this->mark('2027-01-09', ['is_busy' => true]);
        $this->mark('2027-01-10', ['is_busy' => true]);

        $this->assertSame('too_soon', $this->reason('2027-01-09'), 'a busy day needs 4 days');
        $this->assertNull($this->reason('2027-01-10'), 'today + 4 days is enough for a busy day');
    }

    public function test_the_notice_has_no_hour_cut_off(): void
    {
        $this->travelTo('2027-01-06 23:59:00');

        $this->assertNull($this->reason('2027-01-08'));

        $this->travelTo('2027-01-07 00:00:00');

        $this->assertSame('too_soon', $this->reason('2027-01-08'));
    }

    public function test_customers_order_up_to_60_days_ahead(): void
    {
        $this->assertNull($this->reason('2027-03-07'), 'today + 60 days');
        $this->assertSame('too_far', $this->reason('2027-03-09'));
    }

    public function test_nothing_is_delivered_or_picked_up_on_a_monday(): void
    {
        $this->assertSame('monday', $this->reason('2027-01-11'));
        $this->assertSame('monday', $this->reason('2027-01-11', Fulfilment::Delivery));
    }

    public function test_a_closed_fulfilment_day_or_production_day_refuses_the_order(): void
    {
        $this->mark('2027-01-13', ['is_closed' => true]);

        $this->assertSame('closed', $this->reason('2027-01-13'), 'closed on the fulfilment day');
        $this->assertSame('closed', $this->reason('2027-01-14'), 'closed on the production day');
        $this->assertNull($this->reason('2027-01-15'));
    }

    public function test_a_no_delivery_day_refuses_a_delivery_and_accepts_a_pickup(): void
    {
        $this->mark('2027-01-15', ['is_no_delivery' => true]);

        $this->assertSame('no_delivery', $this->reason('2027-01-15', Fulfilment::Delivery));
        $this->assertNull($this->reason('2027-01-15', Fulfilment::Pickup));
        $this->assertNull($this->reason('2027-01-16', Fulfilment::Delivery));
    }

    public function test_feasible_dates_lists_every_feasible_date_in_the_horizon(): void
    {
        $this->mark('2027-01-09', ['is_busy' => true]);
        $this->mark('2027-01-13', ['is_closed' => true]);
        $this->mark('2027-01-15', ['is_no_delivery' => true]);
        $this->mark('2027-01-16', []);
        CalendarDay::query()->find('2027-01-16')->capacities()
            ->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 0]);

        $refused = [
            '2027-01-09', // busy: 4 days' notice
            '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22', '2027-03-01', // Mondays
            '2027-01-13', '2027-01-14', // closed fulfilment day, closed production day
            '2027-01-17', // no cake capacity on its production day
        ];
        $pickup = [];
        for ($day = strtotime('2027-01-08'); $day <= strtotime('2027-03-07'); $day += 86400) {
            if (! in_array(date('Y-m-d', $day), $refused, true)) {
                $pickup[] = date('Y-m-d', $day);
            }
        }
        $delivery = array_values(array_diff($pickup, ['2027-01-15']));

        $feasibility = app(Feasibility::class);
        $this->assertSame($pickup, $feasibility->feasibleDates(Fulfilment::Pickup, self::ONE_CAKE));
        $this->assertSame($delivery, $feasibility->feasibleDates(Fulfilment::Delivery, self::ONE_CAKE));
        $this->assertContains('2027-01-17', $feasibility->feasibleDates(Fulfilment::Pickup, ['prajituri' => 1]), 'boxes still fit');
    }
}
