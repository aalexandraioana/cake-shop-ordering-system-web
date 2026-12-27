<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Route;
use App\Models\RouteStop;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** Reference and delivery photos are deleted 30 days after the order is fulfilled or ends (plan 14, D-028). */
class DeleteOldPhotosTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        Storage::fake('local');
    }

    /** An order with a reference photo, whose file is there. */
    private function order(string $date, array $over): Order
    {
        $order = Order::factory()->create($over + ['fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day"))]);
        $path = "reference-photos/{$order->id}.jpg";
        Storage::disk('local')->put($path, 'x');
        OrderItem::factory()->create(['order_id' => $order->id, 'reference_photo_path' => $path]);

        return $order;
    }

    /** Its delivery photo, whose file is there. */
    private function stop(Order $order): RouteStop
    {
        $route = new Route;
        $route->forceFill(['date' => $order->fulfilment_date, 'courier_id' => User::factory()->create()->id, 'started_at' => $order->fulfilment_date])->save();
        $path = "delivery-photos/{$order->id}.jpg";
        Storage::disk('local')->put($path, 'x');
        $stop = new RouteStop;
        $stop->forceFill(['route_id' => $route->id, 'order_id' => $order->id, 'position' => 1, 'delivered_at' => $order->fulfilment_date, 'photo_path' => $path])->save();

        return $stop;
    }

    /** @return array<string, array{string, array<string, string>, string}> the order's day, the order, its photos' last day */
    public static function ended(): array
    {
        $delivery = ['fulfilment' => 'delivery', 'address' => 'x'];

        return [
            'delivered' => ['2027-01-06', $delivery + ['status' => 'delivered'], '2027-02-05'],
            'a failed delivery nobody picked up' => ['2027-01-06', $delivery + ['status' => 'unfulfilled'], '2027-02-05'],
            'picked up' => ['2027-01-06', ['status' => 'picked_up', 'picked_up_at' => '2027-01-06 17:00:00'], '2027-02-05'],
            'picked up a day late' => ['2027-01-06', ['status' => 'picked_up', 'picked_up_at' => '2027-01-07 17:00:00'], '2027-02-06'],
            'never collected' => ['2027-01-06', ['status' => 'ready_for_pickup'], '2027-02-06'],
            'never collected, from a Sunday' => ['2027-01-10', ['status' => 'ready_for_pickup'], '2027-02-11'],
            'cancelled long before its day' => ['2027-02-20', ['status' => 'cancelled', 'cancelled_at' => '2027-01-06 12:00:00'], '2027-02-05'],
        ];
    }

    #[DataProvider('ended')]
    public function test_a_photo_is_kept_through_the_30th_day_and_deleted_after_it(string $date, array $over, string $last): void
    {
        $order = $this->order($date, $over);
        $path = $order->items()->value('reference_photo_path');

        $this->travelTo("{$last} 03:30:00");
        $this->artisan('photos:delete-old')->assertSuccessful();
        Storage::disk('local')->assertExists($path);
        $this->assertSame($path, $order->items()->value('reference_photo_path'));

        $this->travel(1)->days();
        $this->artisan('photos:delete-old')->assertSuccessful();
        Storage::disk('local')->assertMissing($path);
        $this->assertNull($order->items()->value('reference_photo_path'));
    }

    public function test_the_delivery_photo_goes_too_and_nothing_else_does(): void
    {
        $old = $this->order('2027-01-06', ['status' => 'delivered', 'fulfilment' => 'delivery', 'address' => 'x']);
        $stop = $this->stop($old);
        $new = $this->order('2027-02-05', ['status' => 'delivered', 'fulfilment' => 'delivery', 'address' => 'x']);
        $kept = $this->stop($new);
        $toCome = $this->order('2027-02-20', []);
        $this->travelTo('2027-02-06 03:30:00');

        $this->artisan('photos:delete-old')->assertSuccessful();

        $this->assertNull($stop->fresh()->photo_path);
        $this->assertNotNull($stop->fresh()->delivered_at);
        $this->assertSame('delivered', $old->fresh()->status->value);
        $this->assertEqualsCanonicalizing(
            [$kept->photo_path, "reference-photos/{$new->id}.jpg", "reference-photos/{$toCome->id}.jpg"],
            Storage::disk('local')->allFiles(),
        );
        $this->assertNotNull($kept->fresh()->photo_path);
    }

    public function test_a_file_that_cannot_be_deleted_keeps_its_record_for_the_next_night_and_the_others_still_go(): void
    {
        $stuck = $this->order('2027-01-06', ['status' => 'picked_up', 'picked_up_at' => '2027-01-06 12:00:00']);
        $other = $this->order('2027-01-06', ['status' => 'picked_up', 'picked_up_at' => '2027-01-06 12:00:00']);
        $this->travelTo('2027-02-06 03:30:00');
        $disk = Storage::disk('local');
        Storage::shouldReceive('disk')->with('local')->andReturn($broken = \Mockery::mock());
        $broken->shouldReceive('delete')->andReturnUsing(fn (string $path) => $path === "reference-photos/{$stuck->id}.jpg" ? false : $disk->delete($path));

        $this->artisan('photos:delete-old')->assertFailed();

        $this->assertSame("reference-photos/{$stuck->id}.jpg", $stuck->items()->value('reference_photo_path'));
        $this->assertNull($other->items()->value('reference_photo_path'));
    }

    public function test_a_file_already_gone_only_clears_its_record(): void
    {
        $order = $this->order('2027-01-06', ['status' => 'picked_up', 'picked_up_at' => '2027-01-06 12:00:00']);
        Storage::disk('local')->delete("reference-photos/{$order->id}.jpg");
        $this->travelTo('2027-02-06 03:30:00');

        $this->artisan('photos:delete-old')->assertSuccessful();

        $this->assertNull($order->items()->value('reference_photo_path'));
    }
}
