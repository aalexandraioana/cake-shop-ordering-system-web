<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Enums\Role;
use App\Exceptions\OrderNotFeasible;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use App\Services\Feasibility;
use App\Services\PlaceOrder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** "Comenzile mele" (contract C-007): a customer's own orders and cancelling one. Today is Wednesday 6 January 2027. */
class MyOrdersApiTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private User $me;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        // Emails are built by the worker on the live site, not in the request (plan 10).
        Mail::fake();
        $this->me = $this->customer()->fresh();
    }

    private function order(string $date, array $over = [], array $items = [[]]): Order
    {
        $order = Order::factory()->create([
            'user_id' => $this->me->id, 'fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day")),
        ] + $over);
        foreach ($items as $item) {
            OrderItem::factory()->create(['order_id' => $order->id] + $item);
        }

        return $order;
    }

    private function cancel(int $id): TestResponse
    {
        return $this->postJson("/api/orders/{$id}/cancel");
    }

    public function test_guests_and_staff_are_refused(): void
    {
        $order = $this->order('2027-01-13');
        $this->getJson('/api/orders')->assertUnauthorized();
        $this->cancel($order->id)->assertUnauthorized();

        foreach ([Role::Confectioner, Role::Courier, Role::Owner] as $role) {
            $user = User::factory()->create();
            $user->forceFill(['role' => $role])->save();
            $this->actingAs($user->fresh());
            $this->getJson('/api/orders')->assertForbidden();
            $this->cancel($order->id)->assertForbidden();
        }
        $this->assertSame(OrderStatus::Confirmed, $order->fresh()->status);
    }

    public function test_a_customer_sees_their_order_as_it_was_placed(): void
    {
        $box = Product::factory()->box()->create();
        $order = $this->order('2027-01-14', [
            'fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Sibiu', 'phone' => '0722 000 000', 'recipient_name' => 'Ana', 'estimate' => '412.50',
        ], [
            ['message' => 'La mulți ani!', 'figurines' => true, 'notes' => 'Fără nuci.', 'reference_photo_path' => 'reference-photos/a.jpg', 'extras' => '35.00', 'estimate' => '322.50'],
            ['product_id' => $box->id, 'weight_g' => null, 'boxes' => 2, 'units' => 2, 'estimate' => '90.00'],
        ]);

        $response = $this->actingAs($this->me)->getJson('/api/orders')->assertOk();

        $this->assertSame(['orders' => [[
            'id' => $order->id, 'status' => 'confirmed', 'fulfilment' => 'delivery', 'fulfilment_date' => '2027-01-14',
            'from' => '12:00', 'to' => '15:00', 'pickup_until' => '18:00', 'address' => 'Strada Exemplu 1, Sibiu',
            'phone' => '0722 000 000', 'recipient_name' => 'Ana', 'estimate' => '412.50',
            // Made on Wednesday the 13th: through Tuesday (D-008).
            'finished' => false, 'can_change' => true, 'change_until' => '2027-01-12',
            'items' => [
                ['name' => 'Tort de test', 'weight_g' => 2300, 'boxes' => null, 'pieces' => null, 'message' => 'La mulți ani!', 'figurines' => true, 'notes' => 'Fără nuci.', 'photo' => true, 'estimate' => '322.50'],
                ['name' => 'Cutie de test', 'weight_g' => null, 'boxes' => 2, 'pieces' => null, 'message' => null, 'figurines' => false, 'notes' => null, 'photo' => false, 'estimate' => '90.00'],
            ],
        ]]], $response->json());
        $this->assertStringNotContainsString('reference-photos', $response->getContent());
    }

    public function test_only_their_own_orders_the_next_ones_first_then_the_finished_ones_newest_first(): void
    {
        $this->actingAs($this->me);
        $this->assertSame([], $this->getJson('/api/orders')->assertOk()->json('orders'));

        $old = $this->order('2026-11-12', ['status' => 'picked_up']);
        $later = $this->order('2027-01-20');
        $next = $this->order('2027-01-08');
        $today = $this->order('2027-01-06', ['status' => 'unfulfilled', 'fulfilment' => 'delivery', 'address' => 'x']);
        $ended = $this->order('2027-01-05', ['status' => 'unfulfilled', 'fulfilment' => 'delivery', 'address' => 'x']); // D-017: ended with its day
        $cancelled = $this->order('2027-01-22', ['status' => 'cancelled']);
        Order::factory()->create(); // someone else's

        $orders = $this->getJson('/api/orders')->json('orders');

        $this->assertSame([$today->id, $next->id, $later->id, $cancelled->id, $ended->id, $old->id], array_column($orders, 'id'));
        $this->assertSame([false, false, false, true, true, true], array_column($orders, 'finished'));
    }

    public function test_an_order_can_be_cancelled_until_midnight_before_its_production_day(): void
    {
        $this->actingAs($this->me);
        $last = $this->order('2027-01-14'); // Thursday, made on Wednesday
        $late = $this->order('2027-01-14');

        $this->travelTo('2027-01-12 23:59:59');
        $this->cancel($last->id)->assertOk()->assertJson(['id' => $last->id, 'status' => 'cancelled', 'finished' => true, 'can_change' => false]);
        $this->assertSame('2027-01-12 23:59:59', $last->fresh()->cancelled_at->toDateTimeString());

        $this->travelTo('2027-01-13 00:00:00');
        $this->cancel($late->id)->assertConflict()->assertExactJson(['message' => 'too_late']);
        $this->assertSame(OrderStatus::Confirmed, $late->fresh()->status);
        $this->assertFalse(collect($this->getJson('/api/orders')->json('orders'))->firstWhere('id', $late->id)['can_change']);
    }

    /** @return array<string, array{string}> */
    public static function fixedStatuses(): array
    {
        return array_map(fn (string $s) => [$s], array_combine(
            $all = ['in_production', 'on_the_way', 'delivered', 'ready_for_pickup', 'picked_up', 'unfulfilled', 'waiting_for_customer'], $all));
    }

    #[DataProvider('fixedStatuses')]
    public function test_only_a_confirmed_order_can_be_cancelled(string $status): void
    {
        $order = $this->order('2027-01-20', ['status' => $status]);

        $this->actingAs($this->me)->cancel($order->id)->assertConflict();
        $this->assertSame($status, $order->fresh()->status->value);
    }

    public function test_cancelling_twice_changes_nothing_the_second_time(): void
    {
        $order = $this->order('2027-01-13');
        $this->actingAs($this->me)->cancel($order->id)->assertOk();
        $this->travelTo('2027-01-12 10:00:00'); // even after the last moment: the answer was lost

        $this->cancel($order->id)->assertOk()->assertJson(['status' => 'cancelled']);
        $this->assertSame(self::TODAY, $order->fresh()->cancelled_at->toDateTimeString());
    }

    public function test_someone_elses_order_is_not_found(): void
    {
        $theirs = Order::factory()->create(['fulfilment_date' => '2027-01-13', 'production_date' => '2027-01-12']);

        $this->actingAs($this->me)->cancel($theirs->id)->assertNotFound();
        $this->cancel(999999)->assertNotFound();
        $this->assertSame(OrderStatus::Confirmed, $theirs->fresh()->status);
    }

    public function test_a_cancelled_order_gives_its_place_back(): void
    {
        Category::query()->where('key', 'cake')->update(['default_capacity' => 1]);
        $cake = Product::factory()->create();
        $order = $this->order('2027-01-13', [], [['product_id' => $cake->id]]);
        try {
            $this->place('2027-01-13', [$this->cakeItem($cake)]);
            $this->fail('the day was full');
        } catch (OrderNotFeasible) {
        }

        $this->actingAs($this->me)->cancel($order->id)->assertOk();

        $this->assertSame(1, app(Feasibility::class)->remaining('2027-01-12')['cake']);
        $this->assertSame('confirmed', $this->place('2027-01-13', [$this->cakeItem($cake)])->status->value);
    }

    public function test_the_same_request_sent_after_cancelling_places_a_new_order(): void
    {
        $cake = Product::factory()->create();
        $send = fn () => app(PlaceOrder::class)->place($this->me, [
            'fulfilment' => 'pickup', 'fulfilment_date' => '2027-01-13', 'address' => null, 'phone' => '0700000000',
            'request_id' => '0b8f6a52-6a0e-4c53-9a55-0d6c1f6f3a10',
        ], [$this->cakeItem($cake)]);
        $first = $send();
        $this->assertSame($first->id, $send()->id);

        $this->actingAs($this->me)->cancel($first->id)->assertOk();
        $second = $send();

        $this->assertNotSame($first->id, $second->id);
        $this->assertSame('confirmed', $second->fresh()->status->value);
        $this->assertSame('cancelled', $first->fresh()->status->value);
    }

    public function test_the_answers_are_not_stored_by_the_browser(): void
    {
        $order = $this->order('2027-01-13');
        $this->actingAs($this->me);

        foreach ([$this->getJson('/api/orders'), $this->cancel($order->id)] as $response) {
            $this->assertStringContainsString('no-store', $response->assertOk()->headers->get('Cache-Control'));
        }
    }

    public function test_the_list_and_cancelling_are_each_limited_to_60_a_minute_per_customer(): void
    {
        $order = $this->order('2027-01-13');
        $this->actingAs($this->me);
        for ($i = 0; $i < 60; $i++) {
            $this->getJson('/api/orders')->assertOk();
        }
        $this->getJson('/api/orders')->assertTooManyRequests();

        for ($i = 0; $i < 60; $i++) {
            $this->cancel($order->id)->assertOk();
        }
        $this->cancel($order->id)->assertTooManyRequests();

        $this->actingAs($this->customer()->fresh())->getJson('/api/orders')->assertOk();
    }

    public function test_cancelling_loads_the_products_together(): void
    {
        $order = $this->order('2027-01-13', [], [[], [], []]);
        $queries = 0;
        DB::listen(function ($query) use (&$queries) {
            $queries += preg_match('/^select .* from "(order_items|products)"/', $query->sql);
        });

        $this->actingAs($this->me)->cancel($order->id)->assertOk()->assertJsonCount(3, 'items');

        $this->assertSame(2, $queries);
    }

    public function test_cancelling_holds_the_production_day_before_the_order(): void
    {
        $order = $this->order('2027-01-13');
        $locks = [];
        DB::listen(function ($query) use (&$locks) {
            if (str_contains($query->sql, 'for update')) {
                $locks[] = str_contains($query->sql, 'calendar_days') ? 'day' : 'order';
            }
        });

        $this->actingAs($this->me)->cancel($order->id)->assertOk();

        $this->assertSame(['day', 'order'], $locks); // the order PlaceOrder uses (PATTERN-003)
    }
}
