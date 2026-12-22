<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Exceptions\OrderNotFeasible;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use App\Services\Feasibility;
use App\Services\OrderPricing;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Tests\Support\DatabaseRules;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * Single pieces (plan 20b): priced each, ordered by the number of pieces, notes only, 300 a day for all of them
 * together (D-009, D-010, D-012).
 */
class PiecesTest extends TestCase
{
    use DatabaseRules, PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
    }

    private function piece(array $over = []): Product
    {
        return Product::factory()->create(array_merge([
            'category_id' => Category::query()->where('key', 'bucata')->value('id'),
            'name' => 'Cannoli cu fistic',
            'price_per_100g' => null,
            'price_per_piece' => '6.90',
        ], $over));
    }

    private function as(Role $role): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();
        $this->actingAs($user = $user->fresh());

        return $user;
    }

    private function send(array $items, string $date = '2027-01-13')
    {
        return $this->post('/api/orders', ['order' => json_encode([
            'request_id' => (string) Str::uuid(), 'fulfilment' => 'pickup', 'fulfilment_date' => $date, 'phone' => '0700000000', 'items' => $items,
        ])], ['Accept' => 'application/json']);
    }

    public function test_a_piece_costs_its_price_times_the_number_of_pieces_one_unit_each(): void
    {
        $this->assertSame(
            ['price_per_piece' => '6.90', 'extras' => '0.00', 'estimate' => '41.40', 'units' => 6],
            app(OrderPricing::class)->itemEstimate($this->piece(), ['pieces' => 6]),
        );
    }

    public function test_zero_too_many_a_weight_boxes_or_a_cake_option_are_refused(): void
    {
        $piece = $this->piece();
        foreach ([[['pieces' => 0], 'piece_count'], [['pieces' => 301], 'piece_count'], [['pieces' => '6'], 'piece_count'], [[], 'piece_count'],
            [['pieces' => 6, 'weight_g' => 2000], 'piece_count'], [['pieces' => 6, 'boxes' => 1], 'piece_count'],
            [['pieces' => 6, 'message' => 'La mulți ani!'], 'piece_options'], [['pieces' => 6, 'figurines' => true], 'piece_options']] as [$item, $code]) {
            try {
                app(OrderPricing::class)->itemEstimate($piece, $item);
                $this->fail('accepted '.json_encode($item));
            } catch (InvalidArgumentException $e) {
                $this->assertSame($code, $e->getMessage(), json_encode($item));
            }
        }
    }

    public function test_the_catalog_shows_a_piece_with_its_price_and_estimates_it(): void
    {
        $piece = $this->piece(['description' => 'Coji de cannoli, umplutură de fistic. 40 g bucata.']);

        $this->getJson('/api/catalog')->assertOk()->assertJsonPath('products.0', [
            'id' => $piece->id, 'category' => 'bucata', 'unit' => 'piece', 'name' => 'Cannoli cu fistic',
            'description' => 'Coji de cannoli, umplutură de fistic. 40 g bucata.', 'price_per_100g' => null, 'price_per_piece' => '6.90',
            'box_weight_g' => null, 'photo_url' => null,
        ]);
        $this->getJson("/api/catalog/{$piece->id}/estimate?pieces=6")->assertOk()
            ->assertExactJson(['price_per_100g' => null, 'price_per_piece' => '6.90', 'extras' => '0.00', 'estimate' => '41.40']);
        $this->getJson("/api/catalog/{$piece->id}/estimate?pieces=0")->assertStatus(422)->assertJsonPath('errors', ['pieces' => ['piece_count']]);
    }

    public function test_the_owner_adds_and_edits_a_piece_with_a_price_per_piece_and_no_box_weight(): void
    {
        $this->as(Role::Owner);
        $input = ['category' => 'bucata', 'name' => 'Mini pavlova', 'description' => null, 'price_per_piece' => '18', 'active' => true];

        $id = $this->postJson('/api/menu', $input)->assertCreated()
            ->assertJsonPath('price_per_piece', '18.00')->assertJsonPath('price_per_100g', null)->assertJsonPath('unit', 'piece')->json('id');
        unset($input['category']);
        $this->putJson("/api/menu/{$id}", ['price_per_piece' => '19.5'] + $input)->assertOk()->assertJsonPath('price_per_piece', '19.50');

        $this->postJson('/api/menu', ['price_per_piece' => null, 'category' => 'bucata'] + $input)->assertStatus(422)->assertJsonPath('errors', ['price_per_piece' => ['required']]);
        $this->postJson('/api/menu', ['price_per_piece' => '0', 'category' => 'bucata'] + $input)->assertStatus(422)->assertJsonPath('errors', ['price_per_piece' => ['price']]);
        $this->putJson("/api/menu/{$id}", ['price_per_100g' => '5.00'] + $input)->assertStatus(422)->assertJsonPath('errors', ['price_per_100g' => ['price']]);
        $this->putJson("/api/menu/{$id}", ['box_weight_g' => 40] + $input)->assertStatus(422)->assertJsonPath('errors', ['box_weight_g' => ['box_weight']]);
        $cake = Product::factory()->create();
        $this->putJson("/api/menu/{$cake->id}", ['name' => 'Tort', 'price_per_100g' => '12.50', 'price_per_piece' => '6.90', 'active' => true])
            ->assertStatus(422)->assertJsonPath('errors', ['price_per_piece' => ['price']]);
        $this->assertSame('19.50', Product::query()->find($id)->price_per_piece);
    }

    public function test_a_product_has_exactly_one_kind_of_price_and_a_line_one_amount(): void
    {
        $piece = $this->piece();
        $this->assertRejected(fn () => DB::table('products')->where('id', $piece->id)->update(['price_per_100g' => '5.00']), self::CHECK_VIOLATION, 'two prices');
        $this->assertRejected(fn () => DB::table('products')->where('id', $piece->id)->update(['price_per_piece' => null]), self::CHECK_VIOLATION, 'no price');
        $this->assertRejected(fn () => DB::table('products')->where('id', $piece->id)->update(['price_per_piece' => '0']), self::CHECK_VIOLATION, 'a price of 0');

        $line = ['product_id' => $piece->id, 'weight_g' => null, 'pieces' => 6, 'units' => 6, 'price_per_100g' => null, 'price_per_piece' => '6.90', 'estimate' => '41.40'];
        $this->assertRejected(fn () => DB::table('order_items')->insert($this->itemRow(['units' => 5] + $line)), self::CHECK_VIOLATION, '6 pieces counted as 5');
        $this->assertRejected(fn () => DB::table('order_items')->insert($this->itemRow(['boxes' => 6] + $line)), self::CHECK_VIOLATION, 'pieces and boxes');
        $this->assertRejected(fn () => DB::table('order_items')->insert($this->itemRow(['pieces' => 0, 'units' => 0] + $line)), self::CHECK_VIOLATION, '0 pieces');
        $this->assertRejected(fn () => DB::table('order_items')->insert($this->itemRow(['price_per_piece' => null] + $line)), self::CHECK_VIOLATION, 'no price');
        DB::table('order_items')->insert($this->itemRow($line));
        $this->assertSame(1, DB::table('order_items')->count());
    }

    public function test_a_message_of_0_is_a_message_refused_on_a_piece_and_on_a_box(): void
    {
        $piece = $this->piece();
        $box = Product::factory()->box()->create();
        $this->as(Role::Customer);

        $this->send([['product_id' => $piece->id, 'pieces' => 2, 'message' => '0']])->assertStatus(422)->assertJsonPath('errors', ['items.0.pieces' => ['piece_options']]);
        $this->send([['product_id' => $box->id, 'boxes' => 1, 'message' => '0']])->assertStatus(422)->assertJsonPath('errors', ['items.0.boxes' => ['box_options']]);
        $this->assertSame(0, Order::query()->count());
    }

    public function test_an_empty_list_as_the_price_or_box_weight_a_product_must_not_have_is_refused_not_a_server_error(): void
    {
        $this->as(Role::Owner);
        $piece = ['category' => 'bucata', 'name' => 'Mini pavlova', 'description' => null, 'price_per_piece' => '18', 'active' => true];

        $this->postJson('/api/menu', ['price_per_100g' => []] + $piece)->assertStatus(422)->assertJsonPath('errors', ['price_per_100g' => ['price']]);
        $this->postJson('/api/menu', ['box_weight_g' => []] + $piece)->assertStatus(422)->assertJsonPath('errors', ['box_weight_g' => ['box_weight']]);
        $this->postJson('/api/menu', ['category' => 'cake', 'name' => 'Tort', 'price_per_100g' => '12.50', 'price_per_piece' => [], 'active' => true])
            ->assertStatus(422)->assertJsonPath('errors', ['price_per_piece' => ['price']]);
        $this->assertSame(0, Product::query()->count());
    }

    public function test_a_line_has_the_kind_of_price_of_its_amount(): void
    {
        $piece = $this->piece();
        $cake = Product::factory()->create();
        $this->assertRejected(fn () => DB::table('order_items')->insert($this->itemRow(['product_id' => $piece->id, 'weight_g' => null, 'pieces' => 6, 'units' => 6, 'price_per_100g' => '6.90', 'price_per_piece' => null, 'estimate' => '41.40'])), self::CHECK_VIOLATION, 'pieces priced per 100 g');
        $this->assertRejected(fn () => DB::table('order_items')->insert($this->itemRow(['product_id' => $cake->id, 'price_per_100g' => null, 'price_per_piece' => '12.50'])), self::CHECK_VIOLATION, 'a cake priced per piece');
        $this->assertSame(0, DB::table('order_items')->count());
    }

    public function test_an_order_with_pieces_is_placed_priced_by_the_server(): void
    {
        $piece = $this->piece();
        $this->as(Role::Customer);

        $this->postJson('/api/orders/preview', ['fulfilment' => 'pickup', 'items' => [['product_id' => $piece->id, 'pieces' => 6]]])->assertOk()
            ->assertJsonPath('items', [['price_per_100g' => null, 'price_per_piece' => '6.90', 'extras' => '0.00', 'estimate' => '41.40']])->assertJsonPath('estimate', '41.40');
        $this->send([['product_id' => $piece->id, 'pieces' => 6, 'notes' => 'Pentru birou.', 'price_per_piece' => '0.01']])->assertCreated()->assertJsonPath('estimate', '41.40');
        $this->send([['product_id' => $piece->id, 'pieces' => 6, 'message' => 'La mulți ani!']])->assertStatus(422)->assertJsonPath('errors', ['items.0.pieces' => ['piece_options']]);

        $line = OrderItem::query()->sole();
        $this->assertSame([6, 6, '6.90', null, 'Pentru birou.'], [$line->pieces, $line->units, $line->price_per_piece, $line->price_per_100g, $line->notes]);
    }

    public function test_the_300th_piece_of_a_day_passes_and_the_301st_does_not_whatever_the_product(): void
    {
        [$cannoli, $pavlova] = [$this->piece(), $this->piece(['name' => 'Mini pavlova', 'price_per_piece' => '18.00'])];
        $this->place('2027-01-13', [['product_id' => $cannoli->id, 'pieces' => 250], ['product_id' => $pavlova->id, 'pieces' => 49]]);
        $this->place('2027-01-13', [['product_id' => $pavlova->id, 'pieces' => 1]]);

        try {
            $this->place('2027-01-13', [['product_id' => $cannoli->id, 'pieces' => 1]]);
            $this->fail('the 301st piece was accepted');
        } catch (OrderNotFeasible $e) {
            $this->assertSame(['full', ['bucata']], [$e->reason, $e->categories]);
        }
        $this->place('2027-01-13', [$this->boxItem(Product::factory()->box()->create(), 50), $this->cakeItem(Product::factory()->create())]);
        $this->assertSame(['used' => 300, 'capacity' => 300], app(Feasibility::class)->usage('2027-01-12')['bucata']);
    }

    public function test_changing_an_order_counts_its_own_pieces_as_free_and_keeps_an_untouched_line_as_it_was(): void
    {
        $piece = $this->piece();
        $me = $this->as(Role::Customer);
        $id = $this->send([['product_id' => $piece->id, 'pieces' => 300]])->assertCreated()->json('id');
        $piece->update(['price_per_piece' => '7.50']);
        $line = OrderItem::query()->sole();
        $line->forceFill(['produced_at' => now()])->save();
        $change = fn (array $item) => $this->actingAs($me)->post("/api/orders/{$id}", ['order' => json_encode([
            'fulfilment' => 'pickup', 'fulfilment_date' => '2027-01-13', 'phone' => '0700000000', 'items' => [$item],
        ])], ['Accept' => 'application/json']);

        $change(['id' => $line->id, 'product_id' => $piece->id, 'pieces' => 300])->assertOk()->assertJsonPath('estimate', '2070.00');
        $this->assertNotNull($line->fresh()->produced_at);

        $change(['id' => $line->id, 'product_id' => $piece->id, 'pieces' => 299])->assertOk()->assertJsonPath('estimate', '2242.50');
        $this->assertSame([299, '7.50', null], [$line->fresh()->pieces, $line->fresh()->price_per_piece, $line->fresh()->produced_at]);
    }

    public function test_the_board_my_orders_and_the_pickups_say_how_many_pieces(): void
    {
        $piece = $this->piece();
        $order = Order::factory()->create(['fulfilment_date' => '2027-01-07', 'production_date' => '2027-01-06']);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $piece->id, 'weight_g' => null, 'pieces' => 6, 'units' => 6,
            'price_per_100g' => null, 'price_per_piece' => '6.90', 'estimate' => '41.40']);

        $this->as(Role::Confectioner);
        $days = $this->getJson('/api/production')->assertOk()->json('days');
        $this->assertSame(['bucata', 6, null, null, 'bucata', 6, 300],
            [$days[0]['orders'][0]['items'][0]['category'], $days[0]['orders'][0]['items'][0]['pieces'], $days[0]['orders'][0]['items'][0]['weight_g'], $days[0]['orders'][0]['items'][0]['boxes'],
                ...array_values(collect($days[0]['capacity'])->firstWhere('category', 'bucata'))]);

        $this->actingAs($order->user)->getJson('/api/orders')->assertOk()->assertJsonPath('orders.0.items.0.pieces', 6)->assertJsonPath('orders.0.items.0.estimate', '41.40');
        $this->actingAs($order->user)->getJson("/api/orders/{$order->id}")->assertOk()->assertJsonPath('items.0.pieces', 6);

        $this->travelTo('2027-01-07 09:00:00');
        $this->as(Role::Owner);
        $this->getJson('/api/pickups')->assertOk()->assertJsonPath('orders.0.items', [['name' => 'Cannoli cu fistic', 'weight_g' => null, 'boxes' => null, 'pieces' => 6]]);
    }
}
