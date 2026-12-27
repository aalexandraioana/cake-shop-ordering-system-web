<?php

namespace Tests\Feature;

use App\Enums\CategoryUnit;
use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Models\CalendarDay;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\RescheduleProposal;
use App\Models\Route;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** The models follow the foreign keys, so later plans can walk the data. */
class RelationsTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    public function test_a_customer_order_reaches_its_items_products_and_categories(): void
    {
        $item = OrderItem::factory()->create();
        $order = $item->order;

        $this->assertTrue($order->user->is(User::query()->find($order->user_id)));
        $this->assertSame([$order->id], $order->user->orders->pluck('id')->all());
        $this->assertSame([$item->id], $order->items->pluck('id')->all());
        $this->assertSame(CategoryUnit::Cake, $item->product->category->unit);
        $this->assertSame([$item->product_id], $item->product->category->products->pluck('id')->all());
    }

    public function test_an_order_casts_its_status_fulfilment_dates_and_money(): void
    {
        $order = Order::factory()->create(['fulfilment_date' => '2026-12-15', 'production_date' => '2026-12-14', 'estimate' => '287.5'])->fresh();

        $this->assertSame(OrderStatus::Confirmed, $order->status);
        $this->assertSame(Fulfilment::Pickup, $order->fulfilment);
        $this->assertSame('2026-12-14', $order->production_date->toDateString());
        $this->assertSame('287.50', $order->estimate);
    }

    public function test_an_order_reaches_its_proposals_and_address(): void
    {
        $zone = DeliveryZone::query()->create(['name' => 'Cisnădie', 'polygons' => [[[24.1, 45.7], [24.2, 45.7], [24.2, 45.8]]]]);
        $geocode = Geocode::query()->create(['query' => 'strada exemplu 1 cisnadie', 'lat' => 45.71, 'lng' => 24.15, 'zone_id' => $zone->id]);
        $order = Order::factory()->create(['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Cisnădie', 'geocode_id' => $geocode->id]);
        $proposal = RescheduleProposal::query()->forceCreate(['order_id' => $order->id, 'original_date' => '2026-12-15', 'proposed_date' => '2026-12-17', 'reason' => 'capacity']);

        $this->assertSame([$proposal->id], $order->proposals->pluck('id')->all());
        $this->assertTrue($order->geocode->zone->is($zone));
        $this->assertSame([[[24.1, 45.7], [24.2, 45.7], [24.2, 45.8]]], $zone->fresh()->polygons);
    }

    public function test_a_route_reaches_its_courier_and_stops_in_order(): void
    {
        $courier = User::factory()->create();
        $route = Route::query()->forceCreate(['date' => '2026-12-15', 'courier_id' => $courier->id]);
        $second = Order::factory()->create(['fulfilment' => 'delivery', 'address' => 'B']);
        $first = Order::factory()->create(['fulfilment' => 'delivery', 'address' => 'A']);
        $route->stops()->forceCreate(['order_id' => $second->id, 'position' => 2]);
        $route->stops()->forceCreate(['order_id' => $first->id, 'position' => 1]);

        $this->assertTrue($route->courier->is($courier));
        $this->assertSame([$first->id, $second->id], $route->stops->pluck('order_id')->all());
        $this->assertTrue($route->stops->first()->order->is($first));
    }

    public function test_a_calendar_day_reaches_its_capacities(): void
    {
        $day = CalendarDay::query()->create(['date' => '2027-03-07', 'is_busy' => true]);
        $day->capacities()->create(['category_id' => $this->cakeCategory()->id, 'capacity' => 40]);

        $day = CalendarDay::query()->find('2027-03-07');
        $this->assertTrue($day->is_busy);
        $this->assertSame(40, $day->capacities->first()->capacity);
        $this->assertSame('cake', $day->capacities->first()->category->key);
    }
}
