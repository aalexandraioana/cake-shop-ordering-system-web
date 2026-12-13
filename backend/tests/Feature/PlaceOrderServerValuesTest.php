<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Exceptions\OrderNotFeasible;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Services\PlaceOrder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * T-04: price, units, status, production date and owner come from the server, never from the input
 * (AGENTS.md section 4, D-020); a refused order writes nothing.
 */
class PlaceOrderServerValuesTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const SNEAKY = [
        'estimate' => '0.01', 'price_per_100g' => '0.01', 'extras' => '0.00', 'units' => 0,
        'status' => 'delivered', 'production_date' => '2027-01-01', 'user_id' => 999999, 'is_simulation' => true,
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
    }

    public function test_the_server_sets_prices_units_status_production_date_and_owner(): void
    {
        $customer = $this->customer();
        $other = User::factory()->create();
        $cake = Product::factory()->create(['price_per_100g' => '12.50']);
        $box = Product::factory()->box()->create(['price_per_100g' => '4.20', 'box_weight_g' => 750]);

        $order = app(PlaceOrder::class)->place(
            $customer,
            $this->orderInput('2027-01-13', ['user_id' => $other->id] + self::SNEAKY),
            [$this->cakeItem($cake, 2300, ['figurines' => true] + self::SNEAKY), $this->boxItem($box, 3, self::SNEAKY)],
        )->fresh();

        $this->assertSame($customer->id, $order->user_id);
        $this->assertSame(OrderStatus::Confirmed, $order->status);
        $this->assertSame('2027-01-12', $order->production_date->toDateString());
        $this->assertFalse($order->is_simulation);
        $this->assertSame('417.00', $order->estimate, '322.50 for the cake + 94.50 for the boxes');

        $items = $order->items()->orderBy('id')->get();
        $this->assertSame(['12.50', '4.20'], $items->pluck('price_per_100g')->all());
        $this->assertSame(['35.00', '0.00'], $items->pluck('extras')->all());
        $this->assertSame(['322.50', '94.50'], $items->pluck('estimate')->all());
        $this->assertSame([1, 3], $items->pluck('units')->all());
    }

    public function test_a_refused_order_writes_nothing(): void
    {
        $cake = Product::factory()->create();

        try {
            $this->place('2027-01-11', [$this->cakeItem($cake)]); // a Monday
            $this->fail('an order for a Monday was placed');
        } catch (OrderNotFeasible $e) {
            $this->assertSame('monday', $e->reason);
        }

        $this->assertSame(0, Order::query()->count());
        $this->assertSame(0, DB::table('order_items')->count());
        $this->assertSame(0, DB::table('calendar_days')->count());
    }

    public function test_an_order_without_products_is_refused(): void
    {
        $this->expectException(InvalidArgumentException::class);

        $this->place('2027-01-13', []);
    }
}
