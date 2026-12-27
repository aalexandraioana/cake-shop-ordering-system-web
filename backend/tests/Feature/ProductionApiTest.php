<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Category;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use App\Services\Feasibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** The production board and the owner's pickups (contract C-008). Today is Wednesday 6 January 2027. */
class ProductionApiTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Storage::fake('local');
    }

    private function as(Role $role): void
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();
        $this->actingAs($user->fresh());
    }

    /** An order handed over on $date, made the day before; one 2.3 kg cake unless $items says otherwise. */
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

    /** @return array<string, array{string, string}> */
    public static function staffRoutes(): array
    {
        return [
            'the board' => ['GET', '/api/production'],
            'a tick' => ['PUT', '/api/production/items/1'],
            'a photo' => ['GET', '/api/production/items/1/photo'],
            'the pickups' => ['GET', '/api/pickups'],
            'a pickup' => ['PUT', '/api/pickups/1'],
        ];
    }

    #[DataProvider('staffRoutes')]
    public function test_guests_customers_and_couriers_are_refused(string $method, string $path): void
    {
        $this->json($method, $path)->assertUnauthorized();
        foreach ([Role::Customer, Role::Courier] as $role) {
            $this->as($role);
            $this->json($method, $path)->assertForbidden();
        }
    }

    public function test_a_confectioner_does_not_see_or_mark_the_pickups(): void
    {
        $order = $this->order('2027-01-06');
        $this->as(Role::Confectioner);

        $this->getJson('/api/pickups')->assertForbidden();
        $this->putJson("/api/pickups/{$order->id}", ['picked_up' => true])->assertForbidden();
        $this->assertSame('confirmed', $order->fresh()->status->value);
    }

    // --- the board ---

    public function test_the_board_has_what_is_made_today_and_tomorrow_the_earliest_hour_first(): void
    {
        $this->order('2027-01-06'); // made yesterday
        $delivery = $this->order('2027-01-07', $this->delivery());
        $pickup = $this->order('2027-01-07');
        $second = $this->order('2027-01-07');
        $this->order('2027-01-07', ['status' => 'cancelled']);
        $tomorrow = $this->order('2027-01-08');
        $this->order('2027-01-09'); // made the day after tomorrow

        foreach ([Role::Confectioner, Role::Owner] as $role) {
            $this->as($role);
            $days = $this->getJson('/api/production')->assertOk()->json('days');

            $this->assertSame(['2027-01-06', '2027-01-07'], array_column($days, 'date'));
            $this->assertSame(['2027-01-07', '2027-01-08'], array_column($days, 'fulfilment_date'));
            // The pickup hours start at 10:00, the delivery window at 12:00 (D-011).
            $this->assertSame([$pickup->id, $second->id, $delivery->id], array_column($days[0]['orders'], 'id'));
            $this->assertSame([$tomorrow->id], array_column($days[1]['orders'], 'id'));
        }
    }

    public function test_an_order_shows_what_is_made_and_no_personal_data(): void
    {
        $zone = DeliveryZone::query()->create(['name' => 'Șelimbăr', 'polygons' => [[[[24, 45], [25, 45], [25, 46], [24, 45]]]]]);
        $street = Geocode::query()->create(['query' => 'q', 'lat' => 45.5, 'lng' => 24.5, 'label' => 'Strada Exemplu', 'zone_id' => $zone->id]);
        $user = User::factory()->create(['name' => 'Nume Privat', 'email' => 'privat@example.ro']);
        $box = Product::factory()->box()->create();
        $order = $this->order('2027-01-07', $this->delivery([
            'user_id' => $user->id, 'geocode_id' => $street->id, 'phone' => '0799999999', 'recipient_name' => 'Destinatar Privat',
        ]), [
            ['message' => 'La mulți ani!', 'figurines' => true, 'notes' => 'Fără nuci.', 'reference_photo_path' => 'reference-photos/a.jpg'],
            ['product_id' => $box->id, 'weight_g' => null, 'boxes' => 3, 'units' => 3],
        ]);
        [$cake, $boxes] = $order->items()->orderBy('id')->get();
        $this->as(Role::Confectioner);

        $response = $this->getJson('/api/production')->assertOk();

        $this->assertSame([
            'id' => $order->id, 'fulfilment' => 'delivery', 'from' => '12:00', 'to' => '15:00', 'zone' => 'Șelimbăr',
            'items' => [
                [
                    'id' => $cake->id, 'category' => 'cake', 'name' => 'Tort de test', 'weight_g' => 2300, 'boxes' => null, 'pieces' => null,
                    'message' => 'La mulți ani!', 'figurines' => true, 'notes' => 'Fără nuci.',
                    'photo_url' => "/api/production/items/{$cake->id}/photo",
                    'version' => $response->json('days.0.orders.0.items.0.version'),
                    'done' => ['product' => false, 'message' => false, 'figurines' => false],
                ],
                [
                    'id' => $boxes->id, 'category' => 'prajituri', 'name' => 'Cutie de test', 'weight_g' => null, 'boxes' => 3, 'pieces' => null,
                    'message' => null, 'figurines' => false, 'notes' => null, 'photo_url' => null,
                    'version' => $response->json('days.0.orders.0.items.1.version'),
                    'done' => ['product' => false, 'message' => false, 'figurines' => false],
                ],
            ],
        ], $response->json('days.0.orders.0'));
        foreach (['Privat', 'privat@', '0799999999', 'Strada Exemplu', 'reference-photos'] as $private) {
            $this->assertStringNotContainsString($private, $response->getContent());
        }
    }

    public function test_the_capacity_is_the_one_the_checkout_counts_with(): void
    {
        $box = Product::factory()->box()->create();
        $this->order('2027-01-07', [], [[], [], ['product_id' => $box->id, 'weight_g' => null, 'boxes' => 4, 'units' => 4]]);
        $this->order('2027-01-07', ['status' => 'cancelled']);
        DB::table('calendar_days')->insert(['date' => '2027-01-06']);
        DB::table('day_capacities')->insert([
            'date' => '2027-01-06', 'category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 25,
        ]);
        $this->as(Role::Confectioner);

        $days = $this->getJson('/api/production')->assertOk()->json('days');

        $this->assertSame([
            ['category' => 'cake', 'used' => 2, 'capacity' => 25],
            ['category' => 'prajituri', 'used' => 4, 'capacity' => 50],
            ['category' => 'saratele', 'used' => 0, 'capacity' => 50],
            ['category' => 'bucata', 'used' => 0, 'capacity' => 300],
        ], $days[0]['capacity']);
        $remaining = app(Feasibility::class)->remaining('2027-01-06');
        foreach ($days[0]['capacity'] as $row) {
            $this->assertSame($remaining[$row['category']], $row['capacity'] - $row['used']);
        }
        $this->assertSame([0, 0, 0, 0], array_column($days[1]['capacity'], 'used'));
    }

    // --- the ticks ---

    public function test_each_part_is_ticked_and_unticked_on_its_own(): void
    {
        $item = $this->order('2027-01-07', [], [['message' => 'La mulți ani!', 'figurines' => true]])->items()->sole();
        $this->as(Role::Confectioner);
        $tick = fn (string $part, bool $done) => $this->putJson("/api/production/items/{$item->id}", ['part' => $part, 'done' => $done])->assertOk()->json('done');

        $this->assertSame(['product' => false, 'message' => true, 'figurines' => false], $tick('message', true));
        $this->assertSame(['product' => true, 'message' => true, 'figurines' => false], $tick('product', true));
        $this->assertSame(['product' => true, 'message' => true, 'figurines' => true], $tick('figurines', true));
        $this->assertSame(['product' => true, 'message' => false, 'figurines' => true], $tick('message', false));
        $this->assertSame(['product' => true, 'message' => false, 'figurines' => true], $this->getJson('/api/production')->json('days.0.orders.0.items.0.done'));
    }

    public function test_the_same_tick_sent_twice_keeps_the_first_time(): void
    {
        $item = $this->order('2027-01-08')->items()->sole(); // tomorrow's work can be ticked early
        $this->as(Role::Owner);
        $tick = ['part' => 'product', 'done' => true];

        $this->putJson("/api/production/items/{$item->id}", $tick)->assertOk();
        $this->travel(5)->minutes();
        $this->putJson("/api/production/items/{$item->id}", $tick)->assertOk();

        $this->assertSame('2027-01-06 09:00:00', $item->fresh()->produced_at->toDateTimeString());
    }

    public function test_a_part_the_product_does_not_have_or_a_wrong_field_is_refused_with_a_code(): void
    {
        $item = $this->order('2027-01-07')->items()->sole();
        $this->as(Role::Confectioner);
        $put = fn (array $body) => $this->putJson("/api/production/items/{$item->id}", $body)->assertUnprocessable()->json('errors');

        $this->assertSame(['part' => ['invalid']], $put(['part' => 'message', 'done' => true]));
        $this->assertSame(['part' => ['invalid']], $put(['part' => 'figurines', 'done' => true]));
        $this->assertSame(['part' => ['invalid']], $put(['part' => 'units', 'done' => true]));
        $this->assertSame(['part' => ['required'], 'done' => ['required']], $put([]));
        $this->assertSame(['done' => ['invalid']], $put(['part' => 'product', 'done' => 'maybe']));
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function changes(): array
    {
        return [
            'weight' => [['weight_g' => 3000]],
            'message' => [['message' => 'Ioana']],
            'message taken off' => [['message' => null]],
            'figurines' => [['figurines' => false]],
            'notes' => [['notes' => 'Fără nuci.']],
            'photo' => [['reference_photo_path' => 'reference-photos/b.jpg']],
        ];
    }

    #[DataProvider('changes')]
    public function test_a_tick_on_a_product_changed_since_it_was_shown_is_refused(array $change): void
    {
        $item = $this->order('2027-01-08', [], [['message' => 'Ana', 'figurines' => true, 'reference_photo_path' => 'reference-photos/a.jpg']])->items()->sole();
        $this->as(Role::Confectioner);
        $version = fn () => $this->getJson('/api/production')->json('days.1.orders.0.items.0.version');
        $seen = $version();
        $this->assertIsString($seen);
        $item->forceFill($change)->save();

        $this->putJson("/api/production/items/{$item->id}", ['part' => 'message', 'done' => true, 'version' => $seen])
            ->assertConflict()->assertExactJson(['message' => 'changed']);
        $this->assertNull($item->fresh()->message_done_at);

        $this->putJson("/api/production/items/{$item->id}", ['part' => 'product', 'done' => true, 'version' => $version()])->assertOk();
    }

    public function test_other_ticks_do_not_make_a_product_another_version(): void
    {
        $item = $this->order('2027-01-07', [], [['message' => 'Ana']])->items()->sole();
        $this->as(Role::Confectioner);
        $seen = $this->getJson('/api/production')->json('days.0.orders.0.items.0.version');
        $this->assertIsString($seen);

        foreach (['product', 'message'] as $part) {
            $this->putJson("/api/production/items/{$item->id}", ['part' => $part, 'done' => true, 'version' => $seen])->assertOk();
        }
    }

    public function test_a_tick_holds_the_product_before_looking_at_it(): void
    {
        $item = $this->order('2027-01-07')->items()->sole();
        $this->as(Role::Confectioner);
        $queries = [];
        DB::listen(function ($query) use (&$queries) {
            $queries[] = $query->sql;
        });

        $this->putJson("/api/production/items/{$item->id}", ['part' => 'product', 'done' => true])->assertOk();

        $about = array_values(array_filter($queries, fn (string $sql) => str_contains($sql, 'order_items') || str_contains($sql, '"orders"')));
        $this->assertStringContainsString('for update', $about[0]);
        $this->assertStringContainsString('"orders"', $about[1]);
    }

    public function test_only_what_is_on_the_board_can_be_ticked(): void
    {
        $this->as(Role::Confectioner);
        $gone = [
            $this->order('2027-01-06'),
            $this->order('2027-01-09'),
            $this->order('2027-01-07', ['status' => 'cancelled']),
        ];

        foreach ($gone as $order) {
            $item = $order->items()->sole();
            $this->putJson("/api/production/items/{$item->id}", ['part' => 'product', 'done' => true])->assertNotFound();
            $this->assertNull($item->fresh()->produced_at);
        }
        $this->putJson('/api/production/items/999999', ['part' => 'product', 'done' => true])->assertNotFound();
    }

    // --- the reference photo (D-037) ---

    public function test_staff_open_a_reference_photo_and_nothing_keeps_a_copy(): void
    {
        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        Storage::disk('local')->put('reference-photos/a.png', $bytes);
        $item = $this->order('2027-01-07', [], [['reference_photo_path' => 'reference-photos/a.png']])->items()->sole();
        $this->as(Role::Confectioner);

        $response = $this->get("/api/production/items/{$item->id}/photo")->assertOk()->assertHeader('Content-Type', 'image/png');

        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertSame($bytes, $response->streamedContent());
    }

    public function test_a_photo_that_is_not_there_is_a_404(): void
    {
        $order = $this->order('2027-01-07', [], [[], ['reference_photo_path' => 'reference-photos/deleted.png']]);
        $this->as(Role::Owner);

        foreach ($order->items as $item) {
            $this->getJson("/api/production/items/{$item->id}/photo")->assertNotFound();
        }
        $this->getJson('/api/production/items/999999/photo')->assertNotFound();
    }

    // --- the owner's pickups (D-025) ---

    public function test_the_owner_sees_todays_pickups_and_failed_deliveries_with_who_comes(): void
    {
        $user = User::factory()->create(['name' => 'Nume Client', 'email' => 'client@example.ro']);
        $box = Product::factory()->box()->create();
        $pickup = $this->order('2027-01-06', ['user_id' => $user->id, 'status' => 'ready_for_pickup', 'phone' => '0722000000', 'recipient_name' => 'Ana'], [
            [], ['product_id' => $box->id, 'weight_g' => null, 'boxes' => 2, 'units' => 2],
        ]);
        $failed = $this->order('2027-01-06', $this->delivery(['status' => 'unfulfilled']));
        $this->order('2027-01-06', $this->delivery()); // still to be delivered
        $this->order('2027-01-06', $this->delivery(['status' => 'delivered']));
        $this->order('2027-01-06', ['status' => 'cancelled']);
        $this->order('2027-01-06', ['status' => 'waiting_for_customer']);
        $this->order('2027-01-03', ['status' => 'ready_for_pickup']); // Sunday: could be collected until Tuesday (D-020)
        $this->order('2027-01-07');
        $this->as(Role::Owner);

        $body = $this->getJson('/api/pickups')->assertOk()->json();

        $this->assertSame(['date' => '2027-01-06', 'from' => '10:00', 'to' => '18:00'], array_diff_key($body, ['orders' => 0]));
        $this->assertSame([$pickup->id, $failed->id], array_column($body['orders'], 'id'));
        $this->assertSame([
            'id' => $pickup->id, 'failed_delivery' => false, 'picked_up_at' => null,
            'customer' => 'Nume Client', 'recipient' => 'Ana', 'email' => 'client@example.ro', 'phone' => '0722000000',
            'items' => [
                ['name' => 'Tort de test', 'weight_g' => 2300, 'boxes' => null, 'pieces' => null],
                ['name' => 'Cutie de test', 'weight_g' => null, 'boxes' => 2, 'pieces' => null],
            ],
        ], $body['orders'][0]);
        $this->assertTrue($body['orders'][1]['failed_delivery']);
    }

    /** @return array<string, array{string, string}> */
    public static function pickable(): array
    {
        return [
            'confirmed, until plan 14 sets the statuses' => ['pickup', 'confirmed'],
            'in production' => ['pickup', 'in_production'],
            'ready' => ['pickup', 'ready_for_pickup'],
            'a failed delivery' => ['delivery', 'unfulfilled'],
        ];
    }

    #[DataProvider('pickable')]
    public function test_a_pickup_is_marked_and_put_back_as_it_was(string $fulfilment, string $status): void
    {
        $order = $this->order('2027-01-06', ($fulfilment === 'delivery' ? $this->delivery() : []) + ['status' => $status]);
        $this->as(Role::Owner);
        $put = fn (bool $picked) => $this->putJson("/api/pickups/{$order->id}", ['picked_up' => $picked])->assertOk();

        $put(true)->assertJson(['id' => $order->id, 'picked_up_at' => '09:00', 'failed_delivery' => $fulfilment === 'delivery']);
        $this->travel(5)->minutes();
        $put(true)->assertJson(['picked_up_at' => '09:00']); // sent twice: the first time stays
        $this->assertSame('picked_up', $order->fresh()->status->value);
        $this->assertSame('09:00', $this->getJson('/api/pickups')->json('orders.0.picked_up_at'));

        $put(false)->assertJson(['picked_up_at' => null]);
        $put(false);
        $this->assertSame($status, $order->fresh()->status->value);
    }

    public function test_no_browser_keeps_a_copy_of_who_comes_for_the_pickups(): void
    {
        $order = $this->order('2027-01-06');
        $this->as(Role::Owner);

        foreach ([$this->getJson('/api/pickups'), $this->putJson("/api/pickups/{$order->id}", ['picked_up' => true])] as $response) {
            $this->assertStringContainsString('no-store', $response->assertOk()->headers->get('Cache-Control'));
        }
    }

    public function test_only_what_is_in_todays_list_can_be_marked(): void
    {
        $this->as(Role::Owner);
        $others = [
            $this->order('2027-01-07'),
            $this->order('2027-01-06', $this->delivery()),
            $this->order('2027-01-06', ['status' => 'cancelled']),
        ];

        foreach ($others as $order) {
            $this->putJson("/api/pickups/{$order->id}", ['picked_up' => true])->assertNotFound();
            $this->assertSame($order->status, $order->fresh()->status);
        }
        $this->putJson('/api/pickups/999999', ['picked_up' => true])->assertNotFound();
        $this->putJson("/api/pickups/{$others[0]->id}", [])->assertUnprocessable()->assertJsonPath('errors.picked_up', ['required']);
    }

    public function test_a_pickup_cannot_be_put_back_the_next_day(): void
    {
        $order = $this->order('2027-01-06');
        $this->as(Role::Owner);
        $this->putJson("/api/pickups/{$order->id}", ['picked_up' => true])->assertOk();

        $this->travelTo('2027-01-07 08:00:00');

        $this->putJson("/api/pickups/{$order->id}", ['picked_up' => false])->assertNotFound();
        $this->assertSame('picked_up', $order->fresh()->status->value);
    }
}
