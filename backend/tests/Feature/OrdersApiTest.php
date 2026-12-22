<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Enums\Role;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** The orders API (contract C-007): the preview and placing an order. Today is Wednesday 6 January 2027. */
class OrdersApiTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    /** Real image bytes: the server looks at the content, not at the name. */
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    private const ADDRESS = 'Strada de Probă 10, ap. 5, Sibiu';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Storage::fake('local');
        Http::preventStrayRequests();
    }

    private function as(Role $role): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();
        $this->actingAs($user->fresh());

        return $user;
    }

    /** The street of ADDRESS, already looked up: in the Sibiu zone, or outside every zone. */
    private function knownStreet(bool $inZone = true): Geocode
    {
        $zone = DeliveryZone::query()->create(['name' => 'Sibiu', 'polygons' => [[[[24, 45], [25, 45], [25, 46], [24, 46], [24, 45]]]]]);

        return Geocode::query()->create([
            'query' => 'strada de proba, sibiu', 'lat' => 45.7973, 'lng' => 24.1519, 'label' => 'Strada de Probă, Sibiu', 'zone_id' => $inZone ? $zone->id : null,
        ]);
    }

    private function order(array $over = []): array
    {
        return array_merge([
            'request_id' => (string) Str::uuid(),
            'fulfilment' => 'pickup',
            'fulfilment_date' => '2027-01-13',
            'phone' => '0700 000 000',
            'items' => [],
        ], $over);
    }

    /** As the browser sends it: the order as JSON in one field, the photos as files. */
    private function send(array $order, array $photos = [])
    {
        return $this->post('/api/orders', ['order' => json_encode($order), 'photos' => $photos], ['Accept' => 'application/json']);
    }

    /** A real temporary file, so the server's check reads its content; a fake one reports the type of its name. */
    private function photo(?string $bytes = null, string $name = 'tort.png'): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'order');
        file_put_contents($path, $bytes ?? base64_decode(self::PNG));
        $this->beforeApplicationDestroyed(fn () => @unlink($path));

        return new UploadedFile($path, $name, 'image/png', null, true);
    }

    private function deliveries(string $date, int $count, array $over = []): void
    {
        Order::factory()->count($count)->create([
            'fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1', 'fulfilment_date' => $date,
            'production_date' => date('Y-m-d', strtotime("{$date} -1 day")),
        ] + $over);
    }

    // --- preview ---

    public function test_the_preview_prices_every_item_as_the_catalog_does_and_adds_them_up(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create(['price_per_100g' => '12.50']);
        $box = Product::factory()->box()->create(['price_per_100g' => '4.20', 'box_weight_g' => 750]);

        $response = $this->postJson('/api/orders/preview', ['fulfilment' => 'pickup', 'items' => [
            ['product_id' => $cake->id, 'weight_g' => 2300, 'figurines' => true],
            ['product_id' => $box->id, 'boxes' => 3],
        ]])->assertOk();

        $response->assertJsonPath('estimate', '417.00')->assertJsonPath('items', [
            $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=2300&figurines=1")->json(),
            $this->getJson("/api/catalog/{$box->id}/estimate?boxes=3")->json(),
        ]);
        $this->assertSame(0, Order::query()->count());
    }

    public function test_the_preview_says_for_each_day_whether_it_is_possible_why_not_and_the_hours(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();
        CalendarDay::query()->create(['date' => '2027-01-15', 'is_no_delivery' => true]);
        CalendarDay::query()->create(['date' => '2027-01-20', 'is_closed' => true]);
        CalendarDay::query()->create(['date' => '2027-01-16'])->capacities()
            ->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 0]);
        $this->deliveries('2027-01-19', 10);

        $days = fn (string $fulfilment) => collect($this->postJson('/api/orders/preview', [
            'fulfilment' => $fulfilment, 'items' => [['product_id' => $cake->id, 'weight_g' => 2000]],
        ])->assertOk()->json('days'))->keyBy('date');

        $delivery = $days('delivery');
        $this->assertCount(61, $delivery);
        $this->assertSame(['2027-01-06', '2027-03-07'], [$delivery->keys()->first(), $delivery->keys()->last()]);
        $this->assertSame(['date' => '2027-01-13', 'reason' => null, 'from' => '12:00', 'to' => '15:00'], $delivery['2027-01-13']);
        $this->assertSame(['date' => '2027-01-10', 'reason' => null, 'from' => '10:00', 'to' => '13:00'], $delivery['2027-01-10'], 'a Sunday');
        $this->assertSame(['date' => '2027-01-11', 'reason' => 'monday', 'from' => null, 'to' => null], $delivery['2027-01-11']);
        $this->assertSame(
            ['too_soon', 'no_delivery', 'full', 'window_full', 'closed', 'closed'],
            array_map(fn ($d) => $delivery[$d]['reason'], ['2027-01-07', '2027-01-15', '2027-01-17', '2027-01-19', '2027-01-20', '2027-01-21']),
        );

        $pickup = $days('pickup');
        $this->assertSame(['date' => '2027-01-15', 'reason' => null, 'from' => '10:00', 'to' => '18:00'], $pickup['2027-01-15']);
        $this->assertSame(['date' => '2027-01-10', 'reason' => null, 'from' => '10:00', 'to' => '14:00'], $pickup['2027-01-10']);
        $this->assertNull($pickup['2027-01-19']['reason'], 'a full delivery window leaves pickup open');
    }

    public function test_an_item_that_cannot_be_ordered_is_named(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();
        $hidden = Product::factory()->create(['active' => false]);
        $noWeight = Product::factory()->box()->create(['box_weight_g' => null]);
        $items = [
            ['product_id' => $cake->id, 'weight_g' => 2000],
            ['product_id' => $hidden->id, 'weight_g' => 2000],
        ];

        foreach (['/api/orders/preview' => ['fulfilment' => 'pickup'], '/api/orders' => $this->order()] as $path => $body) {
            $send = fn (array $items) => $path === '/api/orders' ? $this->send(['items' => $items] + $body) : $this->postJson($path, ['items' => $items] + $body);
            $send($items)->assertUnprocessable()->assertJsonPath('errors', ['items.1.product_id' => ['unavailable']]);
            $send([['product_id' => 999999, 'weight_g' => 2000]])->assertJsonPath('errors', ['items.0.product_id' => ['unavailable']]);
            $send([['product_id' => $noWeight->id, 'boxes' => 1]])->assertJsonPath('errors', ['items.0.product_id' => ['unavailable']]);
            $send([['product_id' => $cake->id, 'weight_g' => 1450]])->assertJsonPath('errors', ['items.0.weight_g' => ['cake_weight']]);
            $this->travel(61)->seconds();
        }
        $this->assertSame(0, Order::query()->count());
    }

    // --- placing ---

    public function test_a_pickup_is_placed_and_confirmed_with_the_servers_values(): void
    {
        $customer = $this->as(Role::Customer);
        $cake = Product::factory()->create(['price_per_100g' => '12.50']);
        $sneaky = ['estimate' => '0.01', 'status' => 'delivered', 'user_id' => 999, 'units' => 0, 'is_simulation' => true, 'price_per_100g' => '0.01'];

        $response = $this->send($this->order([
            'address' => 'ignored for a pickup',
            'recipient_name' => ' Ana ',
            'items' => [['product_id' => $cake->id, 'weight_g' => 2000, 'message' => 'La mulți ani!', 'notes' => '', 'figurines' => true] + $sneaky],
        ] + $sneaky))->assertCreated();

        $order = Order::query()->with('items')->sole();
        $response->assertExactJson([
            'id' => $order->id, 'status' => 'confirmed', 'fulfilment' => 'pickup', 'fulfilment_date' => '2027-01-13',
            'from' => '10:00', 'to' => '18:00', 'address' => null, 'estimate' => '285.00',
        ]);
        $this->assertSame([$customer->id, OrderStatus::Confirmed, false], [$order->user_id, $order->status, $order->is_simulation]);
        $this->assertNull($order->address);
        $this->assertNull($order->geocode_id);
        $this->assertSame('Ana', $order->recipient_name);
        $this->assertSame('0700 000 000', $order->phone);
        $item = $order->items->sole();
        $this->assertSame(['La mulți ani!', null, true, '285.00', 1], [$item->message, $item->notes, $item->figurines, $item->estimate, $item->units]);
    }

    public function test_a_delivery_keeps_the_typed_address_and_the_place_found_for_it(): void
    {
        $this->as(Role::Customer);
        $street = $this->knownStreet();

        $this->send($this->order(['fulfilment' => 'delivery', 'address' => self::ADDRESS, 'items' => [$this->cakeItem(Product::factory()->create())]]))
            ->assertCreated()->assertJsonPath('address', self::ADDRESS)->assertJsonPath('from', '12:00')->assertJsonPath('to', '15:00');

        $order = Order::query()->sole();
        $this->assertSame([self::ADDRESS, $street->id], [$order->address, $order->geocode_id]);
    }

    public function test_an_address_outside_the_zones_unknown_or_unchecked_is_refused_and_nothing_is_saved(): void
    {
        $this->as(Role::Customer);
        $street = $this->knownStreet(inZone: false);
        $order = fn () => $this->order(['fulfilment' => 'delivery', 'address' => self::ADDRESS, 'items' => [$this->cakeItem(Product::factory()->create())]]);

        $this->send($order())->assertUnprocessable()->assertJsonPath('errors', ['address' => ['outside_zone']]);

        $street->delete();
        $up = false;
        Http::fake(function () use (&$up) {
            return $up ? Http::response([]) : Http::response('', 500);
        });
        $this->send($order())->assertServiceUnavailable()->assertExactJson(['message' => 'unavailable']);

        $up = true;
        $this->travel(5)->seconds();
        $this->send($order())->assertUnprocessable()->assertJsonPath('errors', ['address' => ['not_found']]);
        $this->assertSame(0, Order::query()->count());
    }

    public function test_the_eleventh_delivery_of_a_window_is_refused_with_other_dates_but_a_pickup_is_not(): void
    {
        $this->as(Role::Customer);
        $this->knownStreet();
        $cake = Product::factory()->create();
        $this->deliveries('2027-01-13', 9);
        $this->deliveries('2027-01-13', 3, ['status' => 'cancelled', 'cancelled_at' => now()]);
        $delivery = fn () => $this->order(['fulfilment' => 'delivery', 'address' => self::ADDRESS, 'items' => [$this->cakeItem($cake)]]);

        $this->send($delivery())->assertCreated();
        $refused = $this->send($delivery())->assertUnprocessable()
            ->assertJsonPath('errors', ['fulfilment_date' => ['window_full']])->assertJsonPath('categories', []);

        $this->assertSame('2027-01-14', $refused->json('alternatives.0'));
        $this->send($this->order(['items' => [$this->cakeItem($cake)]]))->assertCreated();
    }

    // Plan 15 (W-03, W-04): only as many deliveries as a route reaching every stop within 2 hours.
    public function test_a_delivery_the_route_cannot_reach_within_two_hours_is_refused_with_the_dates_where_it_fits(): void
    {
        $this->as(Role::Customer);
        $street = $this->knownStreet();
        $cake = Product::factory()->create();
        // 35 km east of the shop in a straight line: 110 minutes, so the order in Sibiu cannot also be reached in time.
        $far = Geocode::query()->create(['query' => 'departe', 'lat' => 45.760752, 'lng' => 24.6, 'zone_id' => $street->zone_id]);
        $this->deliveries('2027-01-13', 1, ['geocode_id' => $far->id]);
        $this->deliveries('2027-01-13', 2, ['geocode_id' => $far->id, 'status' => 'cancelled', 'cancelled_at' => now()]);
        $delivery = fn () => $this->order(['fulfilment' => 'delivery', 'address' => self::ADDRESS, 'items' => [$this->cakeItem($cake)]]);

        $refused = $this->send($delivery())->assertUnprocessable()
            ->assertJsonPath('errors', ['fulfilment_date' => ['window_full']])->assertJsonPath('categories', []);

        $this->assertSame('2027-01-14', $refused->json('alternatives.0'));
        $this->send($this->order(['items' => [$this->cakeItem($cake)]]))->assertCreated();
        $this->send(['fulfilment_date' => '2027-01-14'] + $delivery())->assertCreated();
    }

    public function test_a_delivery_near_the_others_still_fits_the_route(): void
    {
        $this->as(Role::Customer);
        $street = $this->knownStreet();
        $cake = Product::factory()->create();
        $this->deliveries('2027-01-13', 8, ['geocode_id' => $street->id]);

        $this->send($this->order(['fulfilment' => 'delivery', 'address' => self::ADDRESS, 'items' => [$this->cakeItem($cake)]]))->assertCreated();
    }

    public function test_a_day_that_filled_up_is_refused_with_the_full_categories_and_later_dates(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();
        $existing = Order::factory()->create(['fulfilment_date' => '2027-01-13', 'production_date' => '2027-01-12']);
        OrderItem::factory()->count(20)->for($existing)->create();

        $this->send($this->order(['items' => [$this->cakeItem($cake)]]))->assertUnprocessable()
            ->assertJsonPath('errors', ['fulfilment_date' => ['full']])
            ->assertJsonPath('categories', ['cake'])->assertJsonPath('alternatives.0', '2027-01-14');
    }

    public function test_the_same_request_sent_again_returns_the_same_order(): void
    {
        $customer = $this->as(Role::Customer);
        // The last cake of the day: the second request must not be told that the day is full.
        CalendarDay::query()->create(['date' => '2027-01-12'])->capacities()
            ->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 1]);
        $cake = Product::factory()->create();
        $order = $this->order(['items' => [$this->cakeItem($cake)]]);

        $first = $this->send($order, [0 => $this->photo()])->assertCreated();
        $second = $this->send($order, [0 => $this->photo()])->assertOk();

        $this->assertSame($first->json(), $second->json());
        $this->assertSame(1, $customer->orders()->count());
        $this->assertCount(1, Storage::disk('local')->allFiles());

        // Another customer's order is never returned.
        $this->as(Role::Customer);
        $this->send($order)->assertUnprocessable()->assertJsonPath('errors', ['fulfilment_date' => ['full']]);
    }

    // --- photos ---

    public function test_a_reference_photo_is_kept_private_under_a_random_name(): void
    {
        $this->as(Role::Customer);
        Storage::fake('public');
        $cake = Product::factory()->create();

        $this->send($this->order(['items' => [$this->cakeItem($cake), $this->cakeItem($cake)]]), [1 => $this->photo(name: 'ana.html')])->assertCreated();

        $paths = OrderItem::query()->orderBy('id')->pluck('reference_photo_path')->all();
        $this->assertNull($paths[0]);
        $this->assertMatchesRegularExpression('#^reference-photos/\w{40}\.png$#', $paths[1]);
        Storage::disk('local')->assertExists($paths[1]);
        $this->assertSame([], Storage::disk('public')->allFiles());
        $this->assertFalse(config('filesystems.disks.local.serve'), 'no route serves the private files');
    }

    public function test_a_wrong_photo_is_refused(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();
        $box = Product::factory()->box()->create();
        $send = fn (array $photos) => $this->send($this->order(['items' => [$this->cakeItem($cake), $this->boxItem($box)]]), $photos)->assertUnprocessable();

        $send([0 => $this->photo('<?php echo 1;')])->assertJsonPath('errors', ['photos.0' => ['photo_type']]);
        $big = $this->photo(base64_decode(self::PNG).str_repeat('0', 2048 * 1024));
        $send([0 => $big])->assertJsonPath('errors', ['photos.0' => ['photo_size']]);
        $send([1 => $this->photo()])->assertJsonPath('errors', ['photos.1' => ['photo_item']]);
        $send([7 => $this->photo()])->assertJsonPath('errors', ['photos.7' => ['photo_item']]);
        foreach (['*', '{first}', '00'] as $key) {
            $this->travel(61)->seconds();
            $send([$key => $this->photo()])->assertJsonPath('message', 'photo_item');
        }

        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame(0, Order::query()->count());
    }

    public function test_the_photos_of_an_order_that_is_not_saved_are_deleted(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();

        $this->send($this->order(['fulfilment_date' => '2027-01-11', 'items' => [$this->cakeItem($cake)]]), [0 => $this->photo()])
            ->assertUnprocessable()->assertJsonPath('errors', ['fulfilment_date' => ['monday']]);
        $this->assertSame([], Storage::disk('local')->allFiles());

        OrderItem::creating(fn () => throw new RuntimeException('interrupted'));
        $this->send($this->order(['items' => [$this->cakeItem($cake)]]), [0 => $this->photo()])->assertServerError();
        $this->assertSame([], Storage::disk('local')->allFiles());
        $this->assertSame(0, DB::table('orders')->count());
    }

    // --- input and access ---

    #[DataProvider('wrongFields')]
    public function test_a_wrong_field_is_refused_with_its_code(array $over, string $field, string $code): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();
        $order = array_replace_recursive($this->order(['items' => [$this->cakeItem($cake)]]), $over);

        $this->send($order)->assertUnprocessable()->assertJsonPath('errors', [$field => [$code]]);
        $this->assertSame(0, Order::query()->count());
    }

    public static function wrongFields(): array
    {
        return [
            'no one-time id' => [['request_id' => null], 'request_id', 'required'],
            'a one-time id that is not a uuid' => [['request_id' => 'abc'], 'request_id', 'invalid'],
            'no fulfilment' => [['fulfilment' => null], 'fulfilment', 'required'],
            'an unknown fulfilment' => [['fulfilment' => 'courier'], 'fulfilment', 'invalid'],
            'no date' => [['fulfilment_date' => null], 'fulfilment_date', 'required'],
            'a date that does not exist' => [['fulfilment_date' => '2027-02-30'], 'fulfilment_date', 'invalid'],
            'a date with a time' => [['fulfilment_date' => '2027-01-13 10:00'], 'fulfilment_date', 'invalid'],
            'a delivery without an address' => [['fulfilment' => 'delivery', 'address' => ' '], 'address', 'required'],
            'a long address' => [['fulfilment' => 'delivery', 'address' => str_repeat('a', 256)], 'address', 'max'],
            'no phone' => [['phone' => ''], 'phone', 'required'],
            'a short phone' => [['phone' => '0700 000'], 'phone', 'phone'],
            'a phone with letters' => [['phone' => '0700 000 00a'], 'phone', 'phone'],
            'a phone with 16 digits' => [['phone' => '+4070000000000000'], 'phone', 'phone'],
            'a long recipient' => [['recipient_name' => str_repeat('a', 121)], 'recipient_name', 'max'],
            'a long message' => [['items' => [['message' => str_repeat('ă', 101)]]], 'items.0.message', 'max'],
            'long notes' => [['items' => [['notes' => str_repeat('a', 1001)]]], 'items.0.notes', 'max'],
            'a product id as text' => [['items' => [['product_id' => 'x']]], 'items.0.product_id', 'invalid'],
            'a weight as text' => [['items' => [['weight_g' => '2000']]], 'items.0.weight_g', 'cake_weight'],
        ];
    }

    public function test_no_items_too_many_or_a_broken_order_are_refused(): void
    {
        $this->as(Role::Customer);
        $cake = Product::factory()->create();

        $this->send($this->order())->assertUnprocessable()->assertJsonPath('errors', ['items' => ['required']]);
        $this->send($this->order(['items' => array_fill(0, 21, $this->cakeItem($cake))]))->assertJsonPath('errors', ['items' => ['max']]);
        $this->send($this->order(['items' => ['a' => $this->cakeItem($cake)]]))->assertJsonPath('errors', ['items' => ['invalid']]);
        $this->post('/api/orders', ['order' => '{'], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonPath('errors.items', ['required']);
    }

    public function test_a_list_of_items_that_is_too_long_is_refused_without_checking_each_item(): void
    {
        $this->as(Role::Customer);
        $items = array_fill(0, 21, ['product_id' => 'x']);

        $this->postJson('/api/orders/preview', ['fulfilment' => 'pickup', 'items' => $items])
            ->assertUnprocessable()->assertJsonPath('errors', ['items' => ['max']]);
        $this->send($this->order(['items' => $items, 'phone' => 'x']))
            ->assertUnprocessable()->assertJsonPath('errors', ['items' => ['max'], 'phone' => ['phone']]);
    }

    public function test_figurines_sent_as_null_mean_none(): void
    {
        $this->as(Role::Customer);
        $cake = $this->cakeItem(Product::factory()->create());
        $box = $this->boxItem(Product::factory()->box()->create());

        $this->send($this->order(['items' => [['figurines' => null] + $cake, ['figurines' => null] + $box]]))->assertCreated();

        $this->assertSame([false, false], OrderItem::query()->orderBy('id')->pluck('figurines')->all());
    }

    public function test_malformed_input_is_refused_not_an_error(): void
    {
        $this->as(Role::Customer);
        $this->post('/api/orders', ['order' => ['x']], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonPath('errors.items', ['required']);

        $cake = $this->cakeItem(Product::factory()->create());
        foreach (['0000-01-01', '0001-01-01', '2027-01-05'] as $past) {
            $this->send($this->order(['fulfilment_date' => $past, 'items' => [$cake]]))->assertUnprocessable()
                ->assertExactJson(['message' => 'not_feasible', 'errors' => ['fulfilment_date' => ['too_soon']], 'categories' => [], 'alternatives' => []]);
        }
        $this->assertSame(0, CalendarDay::query()->count(), 'a past date leaves nothing in the calendar');
    }

    public function test_a_failed_save_does_not_put_the_customers_details_in_the_error(): void
    {
        $customer = $this->as(Role::Customer);

        try {
            DB::transaction(fn () => Order::factory()->for($customer)->create(['phone' => '0711222333', 'geocode_id' => 999999]));
            $this->fail('the order should not be saved');
        } catch (QueryException $e) {
            $this->assertStringNotContainsString('0711222333', $e->getMessage());
        }
    }

    public function test_numbers_from_abroad_and_boxes_up_to_a_thousand_are_understood(): void
    {
        $this->as(Role::Customer);
        $box = Product::factory()->box()->create();

        $this->send($this->order(['phone' => '+49 170 0000000', 'items' => [$this->boxItem($box)]]))->assertCreated();
        $this->send($this->order(['items' => [$this->boxItem($box, 1000)]]))->assertJsonPath('errors', ['fulfilment_date' => ['full']]);
        $this->send($this->order(['items' => [$this->boxItem($box, 1001)]]))->assertJsonPath('errors', ['items.0.boxes' => ['max']]);
    }

    public function test_only_a_customer_can_preview_or_place_an_order(): void
    {
        $this->postJson('/api/orders/preview')->assertUnauthorized();
        $this->send($this->order())->assertUnauthorized();
        foreach ([Role::Owner, Role::Confectioner, Role::Courier] as $role) {
            $this->as($role);
            $this->postJson('/api/orders/preview')->assertForbidden();
            $this->send($this->order())->assertForbidden();
        }
    }

    public function test_a_customer_sends_at_most_five_orders_and_sixty_previews_a_minute(): void
    {
        $this->as(Role::Customer);

        for ($i = 0; $i < 5; $i++) {
            $this->send([])->assertUnprocessable();
        }
        $this->send([])->assertTooManyRequests();
        for ($i = 0; $i < 60; $i++) {
            $this->postJson('/api/orders/preview')->assertUnprocessable();
        }
        $this->postJson('/api/orders/preview')->assertTooManyRequests();
    }
}
