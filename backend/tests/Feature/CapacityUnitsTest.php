<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Services\Feasibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** W-01, W-02: capacity is counted in units per category, on the production day, the day before (D-009). */
class CapacityUnitsTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
    }

    public function test_a_cake_is_one_unit_whatever_its_weight_and_n_boxes_are_n_units(): void
    {
        $cake = Product::factory()->create();
        $box = Product::factory()->box()->create();

        $order = $this->place('2027-01-13', [$this->cakeItem($cake, 1500), $this->cakeItem($cake, 4000), $this->boxItem($box, 3)]);

        $this->assertSame([1, 1, 3], $order->items()->orderBy('id')->pluck('units')->all());
        $remaining = app(Feasibility::class)->remaining('2027-01-12');
        $this->assertSame(18, $remaining['cake']);
        $this->assertSame(47, $remaining['prajituri']);
        $this->assertSame(47, $remaining['tarte'], 'the boxes share one limit');
        $this->assertSame(50, $remaining['saratele']);
    }

    public function test_an_order_uses_the_capacity_of_the_day_before_its_fulfilment(): void
    {
        $cake = Product::factory()->create();
        $feasibility = app(Feasibility::class);

        $wednesday = $this->place('2027-01-13', [$this->cakeItem($cake)]);

        $this->assertSame('2027-01-12', $wednesday->production_date->toDateString());
        $this->assertSame(19, $feasibility->remaining('2027-01-12')['cake'], 'Tuesday makes the Wednesday cake');
        $this->assertSame(20, $feasibility->remaining('2027-01-13')['cake'], 'nothing is used on the fulfilment day');

        $tuesday = $this->place('2027-01-12', [$this->cakeItem($cake)]);

        $this->assertSame('2027-01-11', $tuesday->production_date->toDateString());
        $this->assertSame(19, $feasibility->remaining('2027-01-11')['cake'], 'Monday makes the Tuesday cake');
        $this->assertSame(19, $feasibility->remaining('2027-01-12')['cake']);
    }
}
