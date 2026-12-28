<?php

namespace Tests\Feature;

use App\Enums\Fulfilment;
use App\Enums\Role;
use App\Exceptions\OrderNotFeasible;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ShopSetting;
use App\Models\User;
use App\Services\Feasibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** The owner's calendar (contract C-010, plan 12). Today is Wednesday 6 January 2027. */
class OwnerCalendarApiTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
    }

    private function as(Role $role): void
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();
        $this->actingAs($user->fresh());
    }

    /** An order handed over on $date, made the day before; one cake unless $items says otherwise. */
    private function order(string $date, array $over = [], array $items = [[]]): Order
    {
        $order = Order::factory()->create([
            'fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day")),
        ] + $over);
        foreach ($items as $item) {
            OrderItem::factory()->create(['order_id' => $order->id] + $item);
        }

        return $order;
    }

    private function delivery(array $over = []): array
    {
        return ['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Sibiu'] + $over;
    }

    /** One changed day, as the screen sends it. */
    private function day(string $date, array $over = []): array
    {
        return array_merge(['date' => $date, 'busy' => false, 'closed' => false, 'no_delivery' => false], $over);
    }

    /** @param list<array<string, mixed>> $days */
    private function save(array $days = [], array $over = []): TestResponse
    {
        return $this->putJson('/api/calendar', array_merge(['notice_days' => 2, 'busy_notice_days' => 4, 'days' => $days], $over));
    }

    /** Why a cake cannot be ordered for $date, or null when it can. */
    private function refusal(string $date, Fulfilment $fulfilment = Fulfilment::Pickup): ?string
    {
        try {
            app(Feasibility::class)->check($date, $fulfilment, ['cake' => 1]);
        } catch (OrderNotFeasible $e) {
            return $e->reason;
        }

        return null;
    }

    private function assertNothingSaved(): void
    {
        $this->assertSame([2, 4], array_values(ShopSetting::query()->sole()->only('notice_days', 'busy_notice_days')));
        $this->assertSame(0, CalendarDay::query()->where(fn ($q) => $q->where('is_busy', true)->orWhere('is_closed', true)->orWhere('is_no_delivery', true))->count());
        $this->assertDatabaseEmpty('day_capacities');
    }

    /** @return array<string, array{string}> */
    public static function methods(): array
    {
        return ['reading' => ['GET'], 'saving' => ['PUT']];
    }

    #[DataProvider('methods')]
    public function test_only_the_owner_reads_or_saves_the_calendar(string $method): void
    {
        $this->json($method, '/api/calendar')->assertUnauthorized();
        foreach ([Role::Customer, Role::Confectioner, Role::Courier] as $role) {
            $this->as($role);
            $this->json($method, '/api/calendar')->assertForbidden();
        }
    }

    public function test_the_month_shows_each_days_marks_orders_and_limits(): void
    {
        $eclair = Product::factory()->box()->create(['category_id' => Category::query()->where('key', 'eclere')->value('id')]);
        $delivery = $this->order('2027-01-09', $this->delivery(), [[], ['product_id' => $eclair->id, 'weight_g' => null, 'boxes' => 3, 'units' => 3]]);
        $pickup = $this->order('2027-01-09', ['status' => 'in_production']);
        $next = $this->order('2027-01-10');
        // A cancelled order uses nothing; one already delivered or picked up needs the day no more, but it was made.
        $this->order('2027-01-09', ['status' => 'cancelled']);
        $this->order('2027-01-09', $this->delivery(['status' => 'delivered']));
        $this->order('2027-01-09', ['status' => 'picked_up']);
        CalendarDay::query()->create(['date' => '2027-01-08'])
            ->capacities()->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 30]);
        CalendarDay::query()->create(['date' => '2027-01-09', 'is_busy' => true]);
        CalendarDay::query()->create(['date' => '2027-01-20', 'is_closed' => true]);
        CalendarDay::query()->create(['date' => '2027-01-21', 'is_no_delivery' => true]);
        $this->as(Role::Owner);

        $body = $this->getJson('/api/calendar')->assertOk()
            ->assertJson(['month' => '2027-01', 'today' => '2027-01-06', 'last_date' => '2028-01-06', 'notice_days' => 2, 'busy_notice_days' => 4])
            ->json();
        $days = array_column($body['days'], null, 'date');

        $limits = fn (array $cake, array $boxes) => [
            ['category' => 'cake'] + $cake + ['default' => 20],
            ['category' => 'prajituri'] + $boxes + ['default' => 50],
            ['category' => 'saratele', 'used' => 0, 'capacity' => 50, 'default' => 50],
            ['category' => 'bucata', 'used' => 0, 'capacity' => 300, 'default' => 300],
        ];
        $this->assertEquals([
            'date' => '2027-01-08', 'busy' => false, 'closed' => false, 'no_delivery' => false,
            'capacity' => $limits(['used' => 4, 'capacity' => 30], ['used' => 3, 'capacity' => 50]),
            'deliveries' => [], 'pickups' => [], 'made' => [$delivery->id, $pickup->id],
        ], $days['2027-01-08']);
        $this->assertEquals([
            'date' => '2027-01-09', 'busy' => true, 'closed' => false, 'no_delivery' => false,
            'capacity' => $limits(['used' => 1, 'capacity' => 20], ['used' => 0, 'capacity' => 50]),
            'deliveries' => [$delivery->id], 'pickups' => [$pickup->id], 'made' => [$next->id],
        ], $days['2027-01-09']);
        $this->assertSame([true, false], [$days['2027-01-20']['closed'], $days['2027-01-20']['no_delivery']]);
        $this->assertSame([false, true], [$days['2027-01-21']['closed'], $days['2027-01-21']['no_delivery']]);
    }

    public function test_the_month_counts_as_the_checkout_and_the_production_board_do(): void
    {
        $this->order('2027-01-09', [], [[], [], []]);
        $this->as(Role::Owner);

        $days = array_column($this->getJson('/api/calendar')->assertOk()->json('days'), null, 'date');

        $usage = app(Feasibility::class)->usage('2027-01-08');
        $this->assertSame(3, $usage['cake']['used']);
        $this->assertSame(
            array_map(fn (string $key) => ['category' => $key] + $usage[$key], array_keys($usage)),
            array_map(fn (array $limit) => array_diff_key($limit, ['default' => 0]), $days['2027-01-08']['capacity']),
        );
    }

    public function test_a_month_comes_with_the_days_a_range_from_it_can_reach_up_to_a_year_ahead(): void
    {
        $this->as(Role::Owner);

        $dates = array_column($this->getJson('/api/calendar?month=2027-02')->assertOk()->assertJson(['month' => '2027-02'])->json('days'), 'date');
        // A range has at most 62 days: from the last day of February it ends on 30 April at the latest.
        $this->assertSame(['2027-02-01', '2027-04-30', 28 + 61], [$dates[0], end($dates), count($dates)]);

        // The last month is shown whole, though its days after 6 January 2028 cannot be changed.
        $dates = array_column($this->getJson('/api/calendar?month=2028-01')->assertOk()->json('days'), 'date');
        $this->assertSame(['2028-01-01', '2028-01-31', 31], [$dates[0], end($dates), count($dates)]);
        $dates = array_column($this->getJson('/api/calendar?month=2027-12')->assertOk()->json('days'), 'date');
        $this->assertSame('2028-01-06', end($dates));
    }

    #[DataProvider('monthsNotShown')]
    public function test_a_month_outside_the_next_year_is_refused(string $month): void
    {
        $this->as(Role::Owner);

        $this->getJson('/api/calendar?month='.$month)->assertUnprocessable()->assertJsonPath('errors.month', ['invalid']);
    }

    /** @return array<string, array{string}> */
    public static function monthsNotShown(): array
    {
        return ['the one before' => ['2026-12'], 'over a year ahead' => ['2028-02'], 'without a zero' => ['2027-2'], 'a word' => ['februarie']];
    }

    public function test_a_full_day_takes_the_next_order_once_its_capacity_is_raised(): void
    {
        $this->order('2027-01-09', [], array_fill(0, 20, []));
        $this->assertSame('full', $this->refusal('2027-01-09'));
        $this->as(Role::Owner);

        $saved = $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 21]])])->assertOk()->json();

        $this->assertNull($this->refusal('2027-01-09'));
        $this->place('2027-01-09', [$this->cakeItem(Product::factory()->create())]);
        $this->assertSame('full', $this->refusal('2027-01-09'));
        // What was saved comes back as the month shows it, and only the days sent.
        $this->assertSame([2, 4, ['2027-01-08']], [$saved['notice_days'], $saved['busy_notice_days'], array_column($saved['days'], 'date')]);
        $this->assertSame(['category' => 'cake', 'used' => 20, 'capacity' => 21, 'default' => 20], $saved['days'][0]['capacity'][0]);
    }

    public function test_a_capacity_goes_up_to_double_and_a_limit_not_sent_stays(): void
    {
        $this->as(Role::Owner);
        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 40, 'prajituri' => 100, 'saratele' => 100, 'bucata' => 600]])])->assertOk();

        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 25]])])->assertOk();
        $this->save([$this->day('2027-01-08')])->assertOk();

        $this->assertSame([25, 100, 100, 600], array_column(app(Feasibility::class)->usage('2027-01-08'), 'capacity'));
    }

    public function test_a_capacity_cannot_go_below_what_is_ordered(): void
    {
        $order = $this->order('2027-01-09', [], array_fill(0, 19, []));
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 18]])])->assertConflict()
            ->assertJsonPath('message', 'has_orders')
            ->assertJsonPath('days.0.date', '2027-01-08')
            ->assertJsonPath('days.0.capacity.0.used', 19)
            ->assertJsonPath('days.0.made', [$order->id]);
        $this->assertNothingSaved();

        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 19]])])->assertOk();
    }

    /** Since plan 17 the orders that still do not fit move, so raising it is not enough by itself (D-024). */
    public function test_a_capacity_already_below_what_is_ordered_is_saved_once_everything_fits(): void
    {
        $order = $this->order('2027-01-09', [], array_fill(0, 19, []));
        CalendarDay::query()->create(['date' => '2027-01-08'])
            ->capacities()->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 10]);
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 9]])])->assertConflict();
        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 15]])])->assertConflict()->assertJsonPath('moves.0.order', $order->id);
        $this->save([$this->day('2027-01-08', ['capacity' => ['cake' => 19]])])->assertOk();
        $this->assertSame(19, app(Feasibility::class)->usage('2027-01-08')['cake']['capacity']);
    }

    public function test_a_busy_day_asks_for_the_longer_notice(): void
    {
        $this->as(Role::Owner);
        $this->assertNull($this->refusal('2027-01-09'));

        $this->save([$this->day('2027-01-09', ['busy' => true]), $this->day('2027-01-10', ['busy' => true])])->assertOk();

        // 3 days ahead is too soon for a busy day, 4 is enough.
        $this->assertSame('too_soon', $this->refusal('2027-01-09'));
        $this->assertNull($this->refusal('2027-01-10'));
    }

    public function test_new_notice_values_count_from_the_next_order(): void
    {
        CalendarDay::query()->create(['date' => '2027-01-12', 'is_busy' => true]);
        $this->as(Role::Owner);
        $this->assertSame([null, null], [$this->refusal('2027-01-08'), $this->refusal('2027-01-12')]);

        $this->save([], ['notice_days' => 3, 'busy_notice_days' => 7])->assertOk()
            ->assertExactJson(['notice_days' => 3, 'busy_notice_days' => 7, 'days' => []]);

        $this->assertSame(['too_soon', null], [$this->refusal('2027-01-08'), $this->refusal('2027-01-09')]);
        $this->assertSame('too_soon', $this->refusal('2027-01-12'));
    }

    public function test_a_closed_day_refuses_what_is_due_on_it_and_what_is_made_on_it_until_it_is_opened_again(): void
    {
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-13', ['closed' => true])])->assertOk()->assertJsonPath('days.0.closed', true);
        $this->assertSame([null, 'closed', 'closed', null], array_map($this->refusal(...), ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15']));

        $this->save([$this->day('2027-01-13')])->assertOk();
        $this->assertNull($this->refusal('2027-01-13'));
    }

    public function test_a_day_without_deliveries_still_takes_pickups(): void
    {
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-13', ['no_delivery' => true])])->assertOk();

        $this->assertSame('no_delivery', $this->refusal('2027-01-13', Fulfilment::Delivery));
        $this->assertNull($this->refusal('2027-01-13'));
        $this->assertNull($this->refusal('2027-01-14', Fulfilment::Delivery));
    }

    /** A calendar opened before another save must not undo it (review of PR #49). */
    public function test_what_is_not_sent_stays_as_it_is(): void
    {
        CalendarDay::query()->create(['date' => '2027-01-13', 'is_busy' => true, 'is_closed' => true, 'is_no_delivery' => true]);
        ShopSetting::query()->sole()->update(['notice_days' => 3, 'busy_notice_days' => 7]);
        $this->as(Role::Owner);

        $this->putJson('/api/calendar', ['days' => [['date' => '2027-01-13', 'capacity' => ['cake' => 30]]]])->assertOk()
            ->assertJson(['notice_days' => 3, 'busy_notice_days' => 7, 'days' => [['date' => '2027-01-13', 'busy' => true, 'closed' => true, 'no_delivery' => true]]])
            ->assertJsonPath('days.0.capacity.0.capacity', 30);
        $this->putJson('/api/calendar', ['busy_notice_days' => 5, 'days' => [['date' => '2027-01-13', 'closed' => false]]])->assertOk()
            ->assertJson(['notice_days' => 3, 'busy_notice_days' => 5, 'days' => [['busy' => true, 'closed' => false, 'no_delivery' => true]]]);
    }

    public function test_a_mark_that_is_not_sent_is_not_refused_for_its_orders(): void
    {
        $this->order('2027-01-09', $this->delivery());
        CalendarDay::query()->create(['date' => '2027-01-09', 'is_closed' => true]);
        $this->as(Role::Owner);

        $this->putJson('/api/calendar', ['days' => [['date' => '2027-01-09', 'busy' => true]]])->assertOk()->assertJsonPath('days.0.closed', true);
    }

    public function test_a_day_with_orders_cannot_be_closed_and_nothing_else_is_saved(): void
    {
        $delivery = $this->order('2027-01-09', $this->delivery());
        $pickup = $this->order('2027-01-09');
        $made = $this->order('2027-01-10');
        $this->as(Role::Owner);

        $this->save([
            $this->day('2027-01-09', ['closed' => true]),
            $this->day('2027-01-12', ['busy' => true, 'capacity' => ['cake' => 30]]),
        ], ['notice_days' => 3])->assertConflict()
            ->assertJsonPath('message', 'has_orders')
            ->assertJsonCount(1, 'days')
            ->assertJsonPath('days.0.date', '2027-01-09')
            ->assertJsonPath('days.0.deliveries', [$delivery->id])
            ->assertJsonPath('days.0.pickups', [$pickup->id])
            ->assertJsonPath('days.0.made', [$made->id]);
        $this->assertNothingSaved();
    }

    public function test_a_day_whose_orders_are_only_made_on_it_cannot_be_closed_either(): void
    {
        $made = $this->order('2027-01-10');
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-09', ['closed' => true])])->assertConflict()->assertJsonPath('days.0.made', [$made->id]);
        $this->assertNothingSaved();
    }

    public function test_deliveries_stop_only_on_a_day_that_has_none_left(): void
    {
        $delivery = $this->order('2027-01-09', $this->delivery());
        $this->order('2027-01-12');
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-09', ['no_delivery' => true])])->assertConflict()->assertJsonPath('days.0.deliveries', [$delivery->id]);
        $this->assertNothingSaved();
        // A pickup does not need the courier.
        $this->save([$this->day('2027-01-12', ['no_delivery' => true])])->assertOk();
    }

    public function test_cancelled_and_finished_orders_do_not_keep_a_day_open(): void
    {
        $this->order('2027-01-06', $this->delivery(['status' => 'delivered']));
        $this->order('2027-01-06', ['status' => 'picked_up']);
        $this->order('2027-01-07', ['status' => 'cancelled']);
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-06', ['closed' => true, 'no_delivery' => true])])->assertOk();
    }

    public function test_a_day_already_closed_can_be_changed_though_it_has_orders(): void
    {
        $this->order('2027-01-09', $this->delivery());
        CalendarDay::query()->create(['date' => '2027-01-09', 'is_closed' => true, 'is_no_delivery' => true]);
        $this->as(Role::Owner);

        $this->save([$this->day('2027-01-09', ['closed' => true, 'no_delivery' => true, 'busy' => true])])->assertOk()->assertJsonPath('days.0.busy', true);
    }

    public function test_a_range_of_62_days_is_saved_at_once_across_months(): void
    {
        $this->as(Role::Owner);
        $dates = array_map(fn (int $i) => date('Y-m-d', strtotime("2027-07-01 +{$i} days")), range(0, 61));

        $this->save(array_map(fn (string $date) => $this->day($date, ['closed' => true]), $dates))->assertOk()->assertJsonCount(62, 'days');

        $this->assertSame($dates, CalendarDay::query()->where('is_closed', true)->orderBy('date')->get()->map(fn (CalendarDay $day) => $day->date->toDateString())->all());
    }

    #[DataProvider('invalidChanges')]
    public function test_past_days_and_invalid_values_are_refused(array $change, string $field, string $code): void
    {
        $this->as(Role::Owner);

        $response = $this->putJson('/api/calendar', array_merge(['notice_days' => 2, 'busy_notice_days' => 4, 'days' => []], $change));

        $response->assertUnprocessable();
        $this->assertSame([$code], $response->json('errors')[$field] ?? null, $response->getContent());
        $this->assertNothingSaved();
    }

    /** @return array<string, array{array<string, mixed>, string, string}> */
    public static function invalidChanges(): array
    {
        $day = fn (array $over = []) => ['days' => [array_merge(['date' => '2027-01-08', 'busy' => true, 'closed' => false, 'no_delivery' => false], $over)]];
        $many = array_map(fn (int $i) => $day(['date' => date('Y-m-d', strtotime("2027-02-01 +{$i} days"))])['days'][0], range(0, 62));

        return [
            'yesterday' => [$day(['date' => '2027-01-05']), 'days.0.date', 'invalid'],
            'over a year ahead' => [$day(['date' => '2028-01-07']), 'days.0.date', 'invalid'],
            'a date without zeros' => [$day(['date' => '2027-1-8']), 'days.0.date', 'invalid'],
            'no date' => [$day(['date' => null]), 'days.0.date', 'required'],
            'the same day twice' => [['days' => [...$day()['days'], ...$day()['days']]], 'days.0.date', 'invalid'],
            'more than 62 days' => [['days' => $many], 'days', 'max'],
            'no list of days' => [['days' => null], 'days', 'invalid'],
            'a mark left out' => [$day(['closed' => null]), 'days.0.closed', 'required'],
            'a mark that is a word' => [$day(['no_delivery' => 'da']), 'days.0.no_delivery', 'invalid'],
            'more than double the cakes' => [$day(['capacity' => ['cake' => 41]]), 'days.0.capacity.cake', 'invalid'],
            'no cakes at all' => [$day(['capacity' => ['cake' => 0]]), 'days.0.capacity.cake', 'invalid'],
            'half a cake' => [$day(['capacity' => ['cake' => 20.5]]), 'days.0.capacity.cake', 'invalid'],
            'a category without its own limit' => [$day(['capacity' => ['tarte' => 60]]), 'days.0.capacity', 'invalid'],
            'an unknown category' => [$day(['capacity' => ['pizza' => 10]]), 'days.0.capacity', 'invalid'],
            'no notice' => [['notice_days' => 0], 'notice_days', 'invalid'],
            'a notice over 60 days' => [['busy_notice_days' => 61], 'busy_notice_days', 'invalid'],
            'a notice left out' => [['notice_days' => null], 'notice_days', 'required'],
        ];
    }
}
