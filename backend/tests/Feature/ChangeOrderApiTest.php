<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** Changing an order already placed (contract C-007, D-008, D-018). Today is Wednesday 6 January 2027. */
class ChangeOrderApiTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const DAY = '2027-01-14'; // Thursday, made on Wednesday: can be changed through Tuesday the 12th

    private User $me;

    private Product $cake;

    private Product $box;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Http::preventStrayRequests();
        Storage::fake('local');
        $this->me = $this->customer()->fresh();
        $this->cake = Product::factory()->create(['price_per_100g' => '10.00']);
        $this->box = Product::factory()->box()->create();
    }

    /** A pickup of one cake (200 lei) and two boxes, ordered at the prices of the moment. */
    private function order(array $over = [], ?array $items = null): Order
    {
        $order = $this->place(self::DAY, $items ?? [$this->cakeItem($this->cake, 2000, ['message' => 'Ana']), $this->boxItem($this->box, 2)], $over);
        $order->forceFill(['user_id' => $this->me->id])->save();

        return $order->fresh('items');
    }

    /** The order as the browser sends it back, untouched; $over replaces fields. */
    private function body(Order $order, array $over = []): array
    {
        return array_merge([
            'fulfilment' => $order->fulfilment->value, 'fulfilment_date' => $order->fulfilment_date->toDateString(),
            'address' => $order->address, 'phone' => $order->phone, 'recipient_name' => $order->recipient_name,
            'items' => $order->items->sortBy('id')->values()->map(fn (OrderItem $i) => $this->line($i))->all(),
        ], $over);
    }

    private function line(OrderItem $item, array $over = []): array
    {
        return array_merge($item->only(['id', 'product_id', 'weight_g', 'boxes', 'message', 'figurines', 'notes']), [
            'photo' => $item->reference_photo_path === null ? null : 'keep',
        ], $over);
    }

    private function change(Order $order, array $body, array $photos = []): TestResponse
    {
        return $this->actingAs($this->me)->post("/api/orders/{$order->id}", ['order' => json_encode($body), 'photos' => $photos], ['Accept' => 'application/json']);
    }

    private function previewOf(Order $order, array $over = []): TestResponse
    {
        return $this->actingAs($this->me)->postJson('/api/orders/preview', $over + ['order_id' => $order->id] + $this->body($order));
    }

    private function photo(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('a.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
    }

    private function deliverable(string $street): void
    {
        $zone = DeliveryZone::query()->firstOrCreate(['name' => 'Sibiu'], ['polygons' => [[[[24, 45], [25, 45], [25, 46], [24, 46], [24, 45]]]]]);
        Geocode::query()->create(['query' => $street, 'lat' => 45.7973, 'lng' => 24.1519, 'zone_id' => $zone->id]);
    }

    public function test_guests_staff_and_other_customers_are_refused(): void
    {
        $order = $this->order();
        $body = ['order' => json_encode($this->body($order, ['phone' => '0711111111']))];
        $preview = ['order_id' => $order->id] + $this->body($order);
        $this->getJson("/api/orders/{$order->id}")->assertUnauthorized();
        $this->postJson("/api/orders/{$order->id}", $body)->assertUnauthorized();

        foreach ([Role::Confectioner, Role::Courier, Role::Owner] as $role) {
            $user = User::factory()->create();
            $user->forceFill(['role' => $role])->save();
            $this->actingAs($user->fresh());
            $this->getJson("/api/orders/{$order->id}")->assertForbidden();
            $this->postJson("/api/orders/{$order->id}", $body)->assertForbidden();
        }

        $this->actingAs($this->customer()->fresh());
        $this->getJson("/api/orders/{$order->id}")->assertNotFound();
        $this->postJson("/api/orders/{$order->id}", $body)->assertNotFound();
        $this->postJson('/api/orders/preview', $preview)->assertNotFound();
        $this->assertSame('0700000000', $order->fresh()->phone);
    }

    public function test_the_order_to_change_has_its_lines_ids_and_products(): void
    {
        $order = $this->order();
        $response = $this->actingAs($this->me)->getJson("/api/orders/{$order->id}")->assertOk()
            ->assertJson(['id' => $order->id, 'can_change' => true, 'change_until' => '2027-01-12', 'phone' => '0700000000']);

        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertSame($order->items->map(fn ($i) => [$i->id, $i->product_id])->all(), array_map(fn ($i) => [$i['id'], $i['product_id']], $response->json('items')));
        $this->assertSame($this->cake->name, $response->json('items.0.name'));
    }

    public function test_it_can_be_changed_until_midnight_before_its_production_day(): void
    {
        $order = $this->order();
        $this->travelTo('2027-01-12 23:59:59');
        $this->change($order, $this->body($order, ['phone' => '0711111111']))->assertOk()
            ->assertJson(['id' => $order->id, 'status' => 'confirmed', 'fulfilment_date' => self::DAY]);
        $this->assertSame('0711111111', $order->fresh()->phone);

        $this->travelTo('2027-01-13 00:00:00');
        $this->change($order, $this->body($order, ['phone' => '0722222222']))->assertConflict()->assertExactJson(['message' => 'too_late']);
        $this->previewOf($order)->assertConflict()->assertExactJson(['message' => 'too_late']);
        $this->assertSame('0711111111', $order->fresh()->phone);
    }

    /** @return array<string, array{string}> */
    public static function fixedStatuses(): array
    {
        return array_map(fn (string $s) => [$s], array_combine(
            $all = ['in_production', 'on_the_way', 'delivered', 'ready_for_pickup', 'picked_up', 'unfulfilled', 'waiting_for_customer', 'cancelled'], $all));
    }

    #[DataProvider('fixedStatuses')]
    public function test_only_a_confirmed_order_can_be_changed(string $status): void
    {
        $order = $this->order();
        $order->forceFill(['status' => $status])->save();

        $this->change($order, $this->body($order, ['phone' => '0711111111']))->assertConflict();
        $this->assertSame('0700000000', $order->fresh()->phone);
    }

    public function test_untouched_products_keep_their_price_and_ticks_even_when_hidden_changed_ones_get_todays(): void
    {
        $order = $this->order();
        [$cake, $box] = $order->items->sortBy('id')->values()->all();
        foreach ([$cake, $box] as $item) {
            $item->forceFill(['produced_at' => now(), 'message_done_at' => $item === $cake ? now() : null])->save();
        }
        $this->box->forceFill(['price_per_100g' => '99.00', 'active' => false])->save();
        $this->cake->forceFill(['price_per_100g' => '20.00'])->save();

        $this->change($order, $this->body($order, ['items' => [$this->line($cake, ['message' => 'Ioana']), $this->line($box), $this->cakeItem($this->cake, 1500)]]))->assertOk();

        $items = $order->fresh()->items->sortBy('id')->values();
        $this->assertSame([$cake->id, $box->id], [$items[0]->id, $items[1]->id]);
        $this->assertSame(['400.00', $box->estimate, '300.00'], $items->pluck('estimate')->all());
        $this->assertSame('Ioana', $items[0]->message);
        $this->assertNull($items[0]->produced_at);
        $this->assertNull($items[0]->message_done_at);
        $this->assertNotNull($items[1]->produced_at);
        $this->assertSame(number_format(700 + (float) $box->estimate, 2, '.', ''), $order->fresh()->estimate);
    }

    public function test_an_order_moved_to_another_day_is_made_again_at_the_same_price(): void
    {
        $order = $this->order();
        $ticks = ['produced_at', 'message_done_at', 'figurines_done_at'];
        $order->items()->update(array_fill_keys($ticks, now()));
        $this->cake->forceFill(['price_per_100g' => '20.00'])->save();
        $ticked = fn () => $order->items()->get($ticks)->flatMap(fn (OrderItem $i) => array_values($i->only($ticks)))->filter()->count();

        $this->change($order, $this->body($order, ['phone' => '0711111111']))->assertOk();
        $this->assertSame(6, $ticked());

        $this->change($order, $this->body($order, ['fulfilment_date' => '2027-01-15']))->assertOk();
        $this->assertSame(0, $ticked());
        $this->assertSame($order->estimate, $order->fresh()->estimate);
    }

    public function test_a_hidden_product_cannot_be_changed_or_added(): void
    {
        $order = $this->order();
        [$cake, $box] = $order->items->sortBy('id')->values()->all();
        $this->box->forceFill(['active' => false])->save();

        $this->change($order, $this->body($order, ['items' => [$this->line($cake), $this->line($box, ['boxes' => 3])]]))
            ->assertUnprocessable()->assertJsonPath('errors', ['items.1.product_id' => ['unavailable']]);
        $this->assertSame(2, $box->fresh()->boxes);
    }

    public function test_a_line_that_is_not_this_orders_is_refused(): void
    {
        $order = $this->order();
        $other = $this->place(self::DAY, [$this->cakeItem($this->cake)]);
        $mine = $this->line($order->items->sortBy('id')->first());

        foreach ([[$this->line($other->items->first())], [$mine, $mine]] as $items) {
            $this->change($order, $this->body($order, ['items' => $items]))->assertUnprocessable()
                ->assertJsonPath('errors', ['items.'.(count($items) - 1).'.id' => ['item_id']]);
        }
        $this->assertSame(1, $other->items()->count());
    }

    public function test_a_removed_product_leaves_the_order_and_gives_its_place_back(): void
    {
        $order = $this->order();
        $this->change($order, $this->body($order, ['items' => [$this->line($order->items->sortBy('id')->first())]]))->assertOk();

        $this->assertSame(1, $order->items()->count());
        $this->assertSame('200.00', $order->fresh()->estimate);
        $this->assertSame(0, app(Feasibility::class)->usage('2027-01-13')[$this->box->category->key]['used']);
    }

    public function test_its_own_place_counts_as_free_on_a_full_day(): void
    {
        Category::query()->where('key', 'cake')->update(['default_capacity' => 1]);
        $order = $this->order();
        $items = [$this->line($order->items->sortBy('id')->first(), ['weight_g' => 3000])];

        $days = collect($this->previewOf($order, ['items' => $items])->assertOk()->json('days'))->keyBy('date');
        $this->assertNull($days[self::DAY]['reason']);
        $this->change($order, $this->body($order, ['items' => $items]))->assertOk();
        $this->assertSame(3000, $order->items()->sole()->weight_g);

        // Two cakes do not fit a day of one.
        $this->change($order, $this->body($order, ['items' => [...$items, $this->cakeItem($this->cake)]]))
            ->assertUnprocessable()->assertJson(['message' => 'not_feasible', 'errors' => ['fulfilment_date' => ['full']], 'categories' => ['cake']]);
        $this->assertSame(1, $order->items()->count());
    }

    public function test_it_moves_to_another_day_unless_that_day_is_full(): void
    {
        Category::query()->where('key', 'cake')->update(['default_capacity' => 1]);
        $order = $this->order();
        $this->place('2027-01-15', [$this->cakeItem($this->cake)]);

        $this->change($order, $this->body($order, ['fulfilment_date' => '2027-01-15', 'phone' => '0711111111']))->assertUnprocessable()->assertJsonPath('errors.fulfilment_date', ['full']);
        $this->assertSame([self::DAY, '0700000000'], [$order->fresh()->fulfilment_date->toDateString(), $order->fresh()->phone]);

        $this->change($order, $this->body($order, ['fulfilment_date' => '2027-01-16']))->assertOk();
        $this->assertSame('2027-01-15', $order->fresh()->production_date->toDateString());
        $this->assertSame(1, app(Feasibility::class)->remaining('2027-01-13')['cake']);
    }

    public function test_the_date_rules_are_checked_again_only_when_products_date_or_way_change(): void
    {
        $order = $this->order(['recipient_name' => 'Ana']);
        $this->travelTo('2027-01-12 10:00:00');
        DB::table('calendar_days')->updateOrInsert(['date' => self::DAY], ['is_busy' => true]); // four days' notice now
        $dayOf = fn (array $over) => collect($this->previewOf($order, $over)->assertOk()->json('days'))->firstWhere('date', self::DAY)['reason'];
        $fewer = ['items' => [$this->line($order->items->sortBy('id')->first())]];

        $this->assertNull($dayOf([]));
        $this->change($order, $this->body($order, ['phone' => '0711111111', 'recipient_name' => 'Ioana']))->assertOk();
        $this->assertSame('Ioana', $order->fresh()->recipient_name);

        $this->assertSame('too_soon', $dayOf($fewer));
        $this->change($order, $this->body($order, $fewer))->assertUnprocessable()->assertJsonPath('errors.fulfilment_date', ['too_soon']);
        $this->assertSame('too_soon', $dayOf(['fulfilment' => 'delivery']));
    }

    // Plan 15 (W-03, W-04): a new address or a move to delivery must still leave a route within 2 hours.
    public function test_a_change_the_route_cannot_reach_within_two_hours_is_refused(): void
    {
        $this->deliverable('strada de proba, sibiu');
        $zone = DeliveryZone::query()->sole();
        $far = Geocode::query()->create(['query' => 'departe', 'lat' => 45.760752, 'lng' => 24.6, 'zone_id' => $zone->id]);
        $near = Geocode::query()->create(['query' => 'strada langa, cisnadie', 'lat' => 45.760752, 'lng' => 24.146758, 'zone_id' => $zone->id]);
        Order::factory()->create(['fulfilment' => 'delivery', 'address' => 'Strada Departe 1', 'geocode_id' => $far->id,
            'fulfilment_date' => self::DAY, 'production_date' => '2027-01-13']);

        $order = $this->order();
        $this->change($order, $this->body($order, ['fulfilment' => 'delivery', 'address' => 'Strada de Probă 10, Sibiu']))
            ->assertUnprocessable()->assertJsonPath('errors.fulfilment_date', ['window_full']);

        $this->change($order, $this->body($order, ['fulfilment' => 'delivery', 'address' => 'Strada Lângă 2, Cisnădie']))->assertOk();
        $this->assertSame($near->id, $order->fresh()->geocode_id);
        $order = $order->fresh('items');
        $this->change($order, $this->body($order, ['address' => 'Strada de Probă 10, Sibiu']))
            ->assertUnprocessable()->assertJsonPath('errors.fulfilment_date', ['window_full']);
        $this->assertSame($near->id, $order->fresh()->geocode_id);
    }

    public function test_pickup_becomes_delivery_and_back_and_a_new_address_must_be_in_a_zone(): void
    {
        $this->deliverable('strada de proba, sibiu');
        Geocode::query()->create(['query' => 'strada departe, sibiu', 'lat' => 1, 'lng' => 1, 'zone_id' => null]);
        $order = $this->order();

        $this->change($order, $this->body($order, ['fulfilment' => 'delivery', 'address' => 'Strada de Probă 10, Sibiu']))->assertOk()->assertJson(['from' => '12:00', 'address' => 'Strada de Probă 10, Sibiu']);
        $geocode = $order->fresh()->geocode_id;
        $this->assertNotNull($geocode);

        $order = $order->fresh('items');
        $this->change($order, $this->body($order, ['address' => 'Strada Departe 1, Sibiu']))->assertUnprocessable()->assertJsonPath('errors.address', ['outside_zone']);
        // An address left as it was is not looked up again.
        Geocode::query()->whereKey($geocode)->update(['query' => 'altceva']);
        $this->change($order, $this->body($order, ['phone' => '0711111111']))->assertOk();
        $this->assertSame($geocode, $order->fresh()->geocode_id);

        $this->change($order, $this->body($order, ['fulfilment' => 'pickup']))->assertOk();
        $this->assertSame([null, null], [$order->fresh()->address, $order->fresh()->geocode_id]);
    }

    public function test_its_own_delivery_counts_as_free_when_the_window_is_full(): void
    {
        $this->deliverable('strada de proba, sibiu');
        $order = $this->order(['fulfilment' => 'delivery', 'address' => 'Strada de Probă 10, Sibiu']);
        Order::factory()->count(9)->create(['fulfilment' => 'delivery', 'address' => 'x', 'fulfilment_date' => self::DAY, 'production_date' => '2027-01-13']);
        $first = $this->line($order->items->sortBy('id')->first());

        $this->change($order, $this->body($order, ['items' => [$first]]))->assertOk();
    }

    public function test_a_photo_is_kept_replaced_or_removed(): void
    {
        $order = $this->order();
        $cake = $order->items->sortBy('id')->first();
        $path = fn () => $cake->fresh()->reference_photo_path;

        $this->change($order, $this->body($order, ['items' => [$this->line($cake, ['photo' => 'new'])]]), [0 => $this->photo()])->assertOk();
        $first = $path();
        Storage::disk('local')->assertExists($first);
        $cake->refresh()->forceFill(['produced_at' => now()])->save();

        $this->change($order, $this->body($order->fresh('items')))->assertOk();
        $this->assertSame($first, $path());
        $this->assertNotNull($cake->fresh()->produced_at);

        $this->change($order, $this->body($order, ['items' => [$this->line($cake, ['photo' => 'new'])]]), [0 => $this->photo()])->assertOk();
        $second = $path();
        $this->assertNotSame($first, $second);
        Storage::disk('local')->assertMissing($first);
        $this->assertNull($cake->fresh()->produced_at);

        $this->change($order, $this->body($order, ['items' => [$this->line($cake->fresh(), ['photo' => null])]]))->assertOk();
        $this->assertNull($path());
        $this->assertSame([], Storage::disk('local')->allFiles('reference-photos'));
    }

    public function test_a_refused_change_keeps_the_old_photo_and_deletes_the_new_one(): void
    {
        $order = $this->order();
        $cake = $order->items->sortBy('id')->first();
        $this->change($order, $this->body($order, ['items' => [$this->line($cake)]]), [0 => $this->photo()])->assertOk();
        $kept = $cake->fresh()->reference_photo_path;

        $this->change($order, $this->body($order, ['fulfilment_date' => '2027-01-18', 'items' => [$this->line($cake)]]), [0 => $this->photo()])
            ->assertUnprocessable()->assertJsonPath('errors.fulfilment_date', ['monday']);

        $this->assertSame([$kept], Storage::disk('local')->allFiles('reference-photos'));
    }

    public function test_a_new_photo_that_did_not_arrive_is_refused_and_the_old_one_stays(): void
    {
        $order = $this->order();
        $cake = $order->items->sortBy('id')->first();
        $body = $this->body($order, ['items' => [$this->line($cake, ['photo' => 'new'])]]);
        $this->change($order, $body, [0 => $this->photo()])->assertOk();
        $kept = $cake->fresh()->reference_photo_path;

        $this->change($order, $body)->assertUnprocessable()->assertJsonPath('errors', ['photos.0' => ['required']]);

        $this->assertSame($kept, $cake->fresh()->reference_photo_path);
        Storage::disk('local')->assertExists($kept);
    }

    public function test_a_cake_changed_into_a_box_loses_its_photo(): void
    {
        $order = $this->order();
        $cake = $order->items->sortBy('id')->first();
        $this->change($order, $this->body($order, ['items' => [$this->line($cake, ['photo' => 'new'])]]), [0 => $this->photo()])->assertOk();

        $this->change($order, $this->body($order, ['items' => [$this->boxItem($this->box, 2, ['id' => $cake->id, 'photo' => 'keep'])]]))->assertOk();

        $this->assertNull($cake->fresh()->reference_photo_path);
        $this->assertSame([], Storage::disk('local')->allFiles('reference-photos'));
    }

    public function test_the_same_change_sent_twice_gives_the_same_order(): void
    {
        $order = $this->order();
        $body = $this->body($order, ['fulfilment_date' => '2027-01-15', 'items' => [
            $this->line($order->items->sortBy('id')->first(), ['weight_g' => 2500]), $this->cakeItem($this->cake, 1500, ['photo' => 'new']),
        ]]);

        $first = $this->change($order, $body, [1 => $this->photo()])->assertOk()->json();
        $second = $this->change($order, $body, [1 => $this->photo()])->assertOk()->json();

        $this->assertSame($first, $second);
        $this->assertSame([2500, 1500], $order->items()->orderBy('id')->pluck('weight_g')->all());
        $this->assertCount(1, Storage::disk('local')->allFiles('reference-photos'));
        $this->assertSame(1, Order::query()->count());
    }

    public function test_what_the_server_sets_is_never_taken_from_the_customer(): void
    {
        $order = $this->order();
        $cake = $this->line($order->items->sortBy('id')->first(), ['weight_g' => 1500, 'estimate' => '1.00', 'units' => 0, 'price_per_100g' => '0.01', 'reference_photo_path' => 'x']);
        $this->change($order, $this->body($order, ['items' => [$cake], 'estimate' => '1.00', 'status' => 'delivered', 'user_id' => 999, 'production_date' => '2027-02-01']))->assertOk();

        $order->refresh();
        $this->assertSame(['150.00', OrderStatus::Confirmed, $this->me->id, '2027-01-13'], [$order->estimate, $order->status, $order->user_id, $order->production_date->toDateString()]);
        $this->assertSame([1, null], [$order->items()->sole()->units, $order->items()->sole()->reference_photo_path]);
    }

    public function test_the_preview_prices_the_change_as_it_would_be_saved(): void
    {
        $order = $this->order();
        [$cake, $box] = $order->items->sortBy('id')->values()->all();
        $this->cake->forceFill(['price_per_100g' => '20.00'])->save();
        $estimates = fn (array $line) => array_column($this->previewOf($order, ['items' => [$line, $this->line($box)]])->assertOk()->json('items'), 'estimate');

        $this->assertSame(['200.00', $box->estimate], $estimates($this->line($cake)));
        $this->assertSame(['400.00', $box->estimate], $estimates($this->line($cake, ['notes' => 'Fără nuci.'])));
        $this->assertSame(['400.00', $box->estimate], $estimates($this->line($cake, ['photo' => 'new'])));
    }

    public function test_it_holds_both_production_days_the_earlier_first_then_the_order(): void
    {
        $order = $this->order();
        $locks = [];
        DB::listen(function ($query) use (&$locks) {
            if (str_contains($query->sql, 'for update')) {
                $locks[] = str_contains($query->sql, 'calendar_days') ? $query->bindings[0] : 'order';
            }
        });

        $this->change($order, $this->body($order, ['fulfilment_date' => '2027-01-13']))->assertOk();

        $this->assertSame(['2027-01-12', '2027-01-13', 'order'], array_slice($locks, 0, 3));
    }

    public function test_its_products_are_held_too_so_a_tick_meanwhile_is_not_missed(): void
    {
        $order = $this->order();
        $locked = [];
        DB::listen(function ($query) use (&$locked) {
            if (str_contains($query->sql, 'for update')) {
                $locked[] = $query->sql;
            }
        });

        $this->change($order, $this->body($order))->assertOk();

        $this->assertStringContainsString('from "order_items"', end($locked));
    }
}
