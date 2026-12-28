<?php

namespace Tests\Feature;

use App\Models\DeliveryZone;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\RescheduleProposal;
use App\Models\Route;
use App\Models\RouteStop;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Tests\TestCase;

/**
 * Fields the server sets (price, status, owner, units, paths) never come from request input
 * (AGENTS.md §4: price, dates and capacity are computed on the server). fill() drops them.
 */
class MassAssignmentTest extends TestCase
{
    private const SNEAKY = [
        'user_id' => 99, 'order_id' => 99, 'courier_id' => 99, 'route_id' => 99, 'geocode_id' => 99,
        'status' => 'delivered', 'estimate' => '0.01', 'price_per_100g' => '0.01', 'extras' => '0.00',
        'units' => 1, 'production_date' => '2026-12-14', 'is_simulation' => true, 'cancelled_at' => '2026-12-10 10:00:00',
        'produced_at' => '2026-12-10 10:00:00', 'reference_photo_path' => 'other/order.jpg', 'photo_path' => 'other/order.jpg',
        'delivered_at' => '2026-12-10 10:00:00', 'started_at' => '2026-12-10 10:00:00', 'answered_at' => '2026-12-10 10:00:00',
        'message_done_at' => '2026-12-10 10:00:00', 'figurines_done_at' => '2026-12-10 10:00:00',
        'picked_up_at' => '2026-12-10 10:00:00', 'status_before_pickup' => 'ready_for_pickup',
        'original_date' => '2026-12-15', 'pickup_instead' => true,
        'proposed_date' => '2026-12-17', 'position' => 1, 'eta' => '2026-12-10 12:00:00', 'date' => '2026-12-15',
    ];

    private function assertDrops(string $model, array $kept): void
    {
        $filled = (new $model)->fill(self::SNEAKY)->getAttributes();

        foreach (array_keys(self::SNEAKY) as $field) {
            if (! in_array($field, $kept, true)) {
                $this->assertArrayNotHasKey($field, $filled, "{$model} accepted {$field} from input");
            }
        }
    }

    public function test_an_order_takes_only_what_the_customer_types(): void
    {
        $this->assertDrops(Order::class, ['fulfilment', 'fulfilment_date', 'address', 'phone', 'recipient_name']);
    }

    public function test_an_order_item_takes_only_what_the_customer_chooses(): void
    {
        $this->assertDrops(OrderItem::class, ['product_id', 'weight_g', 'boxes', 'message', 'figurines', 'notes']);
    }

    public function test_a_route_stop_takes_only_the_problem_the_courier_types(): void
    {
        $this->assertDrops(RouteStop::class, ['problem']);
    }

    /** No field of these is typed by a user, so Laravel refuses any fill outright (the user's choice, 2026-12-10). */
    public function test_proposals_and_routes_refuse_any_input(): void
    {
        foreach ([RescheduleProposal::class, Route::class] as $model) {
            try {
                (new $model)->fill(self::SNEAKY);
                $this->fail("{$model} accepted input");
            } catch (MassAssignmentException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_a_zone_does_not_send_its_boundary_unless_asked(): void
    {
        $zone = new DeliveryZone(['name' => 'Cisnădie', 'polygons' => [[[24.1, 45.7]]]]);

        $this->assertArrayNotHasKey('polygons', $zone->toArray());
        $this->assertSame([[[24.1, 45.7]]], $zone->polygons);
    }
}
