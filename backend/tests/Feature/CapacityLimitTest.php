<?php

namespace Tests\Feature;

use App\Exceptions\OrderNotFeasible;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Services\Feasibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** M-03, W-01: a category's daily capacity is a hard limit; a full day is refused with later dates (D-009, D-034). */
class CapacityLimitTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
    }

    /** $count cakes already ordered for $fulfilment, made the day before. */
    private function existingCakes(string $fulfilment, int $count, array $order = []): void
    {
        $production = date('Y-m-d', strtotime("{$fulfilment} -1 day"));
        $existing = Order::factory()->create(['fulfilment_date' => $fulfilment, 'production_date' => $production] + $order);
        OrderItem::factory()->count($count)->for($existing)->create();
    }

    private function capacity(string $date, string $category, int $capacity): void
    {
        CalendarDay::query()->firstOrCreate(['date' => $date])
            ->capacities()->create(['category_id' => Category::query()->where('key', $category)->value('id'), 'capacity' => $capacity]);
    }

    public function test_the_21st_cake_of_a_day_is_refused_with_later_dates_but_a_box_still_fits(): void
    {
        $cake = Product::factory()->create();
        $box = Product::factory()->box()->create();
        $this->existingCakes('2027-01-13', 20);

        try {
            $this->place('2027-01-13', [$this->cakeItem($cake)]);
            $this->fail('the 21st cake was accepted');
        } catch (OrderNotFeasible $e) {
            $this->assertSame('full', $e->reason);
            $this->assertSame(['cake'], $e->categories);
            $this->assertSame('2027-01-14', $e->alternatives[0] ?? null, 'the next feasible date comes first');
            $this->assertNotContains('2027-01-13', $e->alternatives);
            foreach ($e->alternatives as $date) {
                $this->assertGreaterThan('2027-01-13', $date);
            }
        }
        $this->assertSame(20, (int) OrderItem::query()->sum('units'));

        $boxes = $this->place('2027-01-13', [$this->boxItem($box, 2)]);

        $this->assertSame(2, $boxes->items->sole()->units);
        $this->assertSame(0, app(Feasibility::class)->remaining('2027-01-12')['cake']);
    }

    public function test_a_capacity_set_for_a_day_replaces_the_default_for_that_day_only(): void
    {
        $cake = Product::factory()->create();
        $this->capacity('2027-01-12', 'cake', 1);
        $feasibility = app(Feasibility::class);

        $this->assertSame(1, $feasibility->remaining('2027-01-12')['cake']);
        $this->assertSame(20, $feasibility->remaining('2027-01-13')['cake']);
        $this->assertSame(50, $feasibility->remaining('2027-01-12')['prajituri'], 'other categories keep their default');

        $this->place('2027-01-13', [$this->cakeItem($cake)]);

        $this->expectException(OrderNotFeasible::class);
        $this->place('2027-01-13', [$this->cakeItem($cake)]);
    }

    public function test_a_raised_capacity_takes_more_than_the_default(): void
    {
        $cake = Product::factory()->create();
        $this->capacity('2027-01-12', 'cake', 21);
        $this->existingCakes('2027-01-13', 20);

        $order = $this->place('2027-01-13', [$this->cakeItem($cake)]);

        $this->assertSame(1, $order->items->sole()->units);
        $this->assertSame(0, app(Feasibility::class)->remaining('2027-01-12')['cake']);
    }

    public function test_a_cancelled_order_frees_its_units_and_every_other_order_uses_them(): void
    {
        $cake = Product::factory()->create();
        $this->capacity('2027-01-12', 'cake', 3);
        $this->existingCakes('2027-01-13', 1, ['status' => 'cancelled', 'cancelled_at' => now()]);
        $this->existingCakes('2027-01-13', 1, ['status' => 'waiting_for_customer']);
        $this->existingCakes('2027-01-13', 1, ['is_simulation' => true]);

        $this->assertSame(1, app(Feasibility::class)->remaining('2027-01-12')['cake'], 'only the cancelled cake is free again');

        $this->place('2027-01-13', [$this->cakeItem($cake)]);

        $this->assertSame(0, app(Feasibility::class)->remaining('2027-01-12')['cake']);
    }
}
