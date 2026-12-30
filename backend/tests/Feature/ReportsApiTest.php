<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Route;
use App\Models\RouteStop;
use App\Models\User;
use App\Services\Feasibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * The owner's reports (contract C-011, plan 18, D-019): orders per product, load per production day, deliveries on
 * time. Today is Wednesday 6 January 2027, 09:00; the window is 12:00-15:00, on Sunday 10:00-13:00 (D-011).
 */
class ReportsApiTest extends TestCase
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

    /** What the owner gets for $month, or for the current one. */
    private function report(?string $month = null): array
    {
        $this->as(Role::Owner);

        return $this->getJson('/api/reports'.($month === null ? '' : "?month={$month}"))->assertOk()->json();
    }

    private function product(string $category, string $name, array $over = []): Product
    {
        return Product::factory()->create($over + ['category_id' => Category::query()->where('key', $category)->value('id'), 'name' => $name]);
    }

    /** An order handed over on $date, made the day before; one cake unless $items says otherwise. */
    private function order(string $date, array $over = [], array $items = [[]]): Order
    {
        $order = Order::factory()->create($over + ['fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day"))]);
        foreach ($items as $item) {
            OrderItem::factory()->create(['order_id' => $order->id] + $item);
        }

        return $order;
    }

    private function boxes(Product $box, int $boxes): array
    {
        return ['product_id' => $box->id, 'weight_g' => null, 'boxes' => $boxes, 'units' => $boxes];
    }

    /** A delivery for $date as the courier left it: delivered at $at, with a problem, or never marked. */
    private function delivery(string $date, ?string $at = null, ?string $problem = null, array $over = []): Order
    {
        $order = $this->order($date, $over + [
            'fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Sibiu',
            'status' => $at !== null ? 'delivered' : ($problem !== null ? 'unfulfilled' : 'on_the_way'),
        ]);
        $route = Route::query()->whereDate('date', $date)->first();
        if ($route === null) {
            $route = new Route;
            $route->forceFill(['date' => $date, 'courier_id' => User::factory()->create()->id, 'started_at' => "{$date} 09:00:00"])->save();
        }
        $stop = new RouteStop;
        $stop->forceFill([
            'route_id' => $route->id, 'order_id' => $order->id, 'position' => $route->stops()->count() + 1,
            'delivered_at' => $at === null ? null : "{$date} {$at}", 'problem' => $problem,
        ])->save();

        return $order;
    }

    public function test_only_the_owner_sees_the_reports(): void
    {
        $this->getJson('/api/reports')->assertUnauthorized();
        foreach ([Role::Customer, Role::Confectioner, Role::Courier] as $role) {
            $this->as($role);
            $this->getJson('/api/reports')->assertForbidden();
        }
    }

    // --- orders per product ---

    public function test_each_product_has_its_orders_and_its_quantity_the_most_ordered_first(): void
    {
        $cake = $this->product('cake', 'Tort de test');
        $box = $this->product('prajituri', 'Cutie de test', ['box_weight_g' => 1000]);
        // Hidden since: it was ordered all the same.
        $piece = $this->product('bucata', 'Bucată de test', ['price_per_100g' => null, 'price_per_piece' => '6.90', 'active' => false]);
        $pieces = ['product_id' => $piece->id, 'weight_g' => null, 'pieces' => 12, 'price_per_100g' => null, 'price_per_piece' => '6.90', 'units' => 12];

        // Two cakes of the same kind in one order are one order.
        $this->order('2027-01-09', [], [['product_id' => $cake->id, 'weight_g' => 1500], ['product_id' => $cake->id, 'weight_g' => 2000], $this->boxes($box, 3)]);
        $this->order('2027-01-12', ['status' => 'waiting_for_customer'], [$this->boxes($box, 2), $pieces]);
        $this->order('2027-01-05', ['status' => 'picked_up'], [$this->boxes($box, 1)]);

        $this->assertSame([
            ['id' => $box->id, 'name' => 'Cutie de test', 'orders' => 3, 'weight_g' => null, 'boxes' => 6, 'pieces' => null],
            ['id' => $piece->id, 'name' => 'Bucată de test', 'orders' => 1, 'weight_g' => null, 'boxes' => null, 'pieces' => 12],
            ['id' => $cake->id, 'name' => 'Tort de test', 'orders' => 1, 'weight_g' => 3500, 'boxes' => null, 'pieces' => null],
        ], $this->report()['products']);
    }

    public function test_cancelled_and_simulated_orders_count_in_none_of_the_reports(): void
    {
        $this->order('2027-01-09', ['status' => 'cancelled']);
        $this->order('2027-01-09', ['is_simulation' => true]);
        $this->delivery('2027-01-05', '12:30:00', null, ['is_simulation' => true]);
        $this->delivery('2027-01-05', null, null, ['status' => 'cancelled']);

        $report = $this->report();

        $this->assertSame([[], []], [$report['products'], $report['load']]);
        $this->assertSame(['on_time' => 0, 'late' => 0, 'early' => 0, 'failed' => 0, 'unmarked' => 0], $report['deliveries']);
    }

    // --- load per production day ---

    public function test_products_count_on_the_fulfilment_day_and_load_on_the_production_day(): void
    {
        $this->order('2027-02-01');

        $january = $this->report('2027-01');
        $february = $this->report('2027-02');

        $this->assertSame([[], ['2027-01-31']], [$january['products'], array_column($january['load'], 'date')]);
        $this->assertSame([[1], []], [array_column($february['products'], 'orders'), $february['load']]);
    }

    public function test_the_load_has_the_days_with_something_made_against_each_days_limits(): void
    {
        $prajituri = $this->product('prajituri', 'Prăjituri', ['box_weight_g' => 1000]);
        $eclere = $this->product('eclere', 'Eclere', ['box_weight_g' => 750]);
        $this->order('2027-01-13', [], [[], [], $this->boxes($prajituri, 4), $this->boxes($eclere, 3)]);
        $this->order('2027-01-09');
        CalendarDay::query()->create(['date' => '2027-01-12'])
            ->capacities()->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 40]);
        // Marked, with nothing made on it.
        CalendarDay::query()->create(['date' => '2027-01-20', 'is_closed' => true]);

        $load = $this->report()['load'];

        $this->assertSame(['2027-01-08', '2027-01-12'], array_column($load, 'date'));
        // Prăjituri and eclairs share one limit (D-009).
        $this->assertSame([
            ['category' => 'cake', 'used' => 2, 'capacity' => 40],
            ['category' => 'prajituri', 'used' => 7, 'capacity' => 50],
            ['category' => 'saratele', 'used' => 0, 'capacity' => 50],
            ['category' => 'bucata', 'used' => 0, 'capacity' => 300],
        ], $load[1]['capacity']);
        // The same numbers as on the production board.
        $usage = app(Feasibility::class)->usage('2027-01-12');
        $this->assertSame(array_map(fn (string $key) => ['category' => $key] + $usage[$key], array_keys($usage)), $load[1]['capacity']);
    }

    public function test_a_simulated_order_uses_the_days_capacity_but_is_not_in_its_load(): void
    {
        $this->order('2027-01-13');
        $this->order('2027-01-13', ['is_simulation' => true], [[], []]);

        $this->assertSame(3, app(Feasibility::class)->usage('2027-01-12')['cake']['used']);
        $this->assertSame(1, $this->report()['load'][0]['capacity'][0]['used']);
    }

    // --- deliveries on time ---

    /** @return array<string, array{string, string, string}> the day, when it was delivered, how it counts */
    public static function deliveryTimes(): array
    {
        return [
            'before the window' => ['2027-01-05', '11:59:59', 'early'],
            'as it opens' => ['2027-01-05', '12:00:00', 'on_time'],
            'in its last minute' => ['2027-01-05', '15:00:59', 'on_time'],
            'after it' => ['2027-01-05', '15:01:00', 'late'],
            'as it opens on a Sunday' => ['2027-01-03', '10:00:00', 'on_time'],
            'after it on a Sunday' => ['2027-01-03', '13:01:00', 'late'],
        ];
    }

    #[DataProvider('deliveryTimes')]
    public function test_a_delivery_is_on_time_inside_its_days_window(string $date, string $at, string $counted): void
    {
        $this->delivery($date, $at);

        $this->assertSame([$counted => 1], array_filter($this->report()['deliveries']));
    }

    public function test_a_failed_delivery_stays_failed_when_it_is_picked_up_later(): void
    {
        $this->delivery('2027-01-05', null, 'nu răspunde');
        $this->delivery('2027-01-05', null, 'altă problemă', ['status' => 'picked_up', 'picked_up_at' => '2027-01-05 17:00:00', 'status_before_pickup' => 'unfulfilled']);

        $this->assertSame(['failed' => 2], array_filter($this->report()['deliveries']));
    }

    public function test_a_past_delivery_nobody_marked_is_counted_apart_todays_not_yet(): void
    {
        // On the route but not marked, and one whose route was never started.
        $this->delivery('2027-01-05');
        $this->order('2027-01-05', ['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 2, Sibiu', 'status' => 'in_production']);
        $this->delivery('2027-01-06');
        $this->order('2027-01-09', ['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 3, Sibiu']);
        // Pickups, one of them a delivery before (Q-023).
        $this->order('2027-01-05', ['status' => 'picked_up']);
        $this->order('2027-01-05', ['status' => 'picked_up', 'pickup_instead' => true]);

        $this->assertSame(['unmarked' => 2], array_filter($this->report()['deliveries']));
    }

    // --- the month ---

    public function test_the_months_go_from_a_year_back_to_the_last_one_customers_can_order_for(): void
    {
        $this->as(Role::Owner);

        // 60 days from 6 January end on 7 March (D-026).
        $range = ['first_month' => '2026-01', 'last_month' => '2027-03'];
        $this->getJson('/api/reports')->assertOk()->assertJson(['month' => '2027-01'] + $range);
        $this->getJson('/api/reports?month=2026-01')->assertOk()->assertJson(['month' => '2026-01'] + $range);
        $this->getJson('/api/reports?month=2027-03')->assertOk()->assertJson(['month' => '2027-03'] + $range);
    }

    /** @return array<string, array{string}> */
    public static function monthsNotShown(): array
    {
        return ['over a year back' => ['month=2025-12'], 'after the last' => ['month=2027-04'], 'without a zero' => ['month=2027-1'], 'a word' => ['month=ianuarie'], 'a list' => ['month[]=2027-01']];
    }

    #[DataProvider('monthsNotShown')]
    public function test_another_month_is_refused(string $query): void
    {
        $this->as(Role::Owner);

        $this->getJson("/api/reports?{$query}")->assertUnprocessable()->assertJsonPath('errors.month', ['invalid']);
    }
}
