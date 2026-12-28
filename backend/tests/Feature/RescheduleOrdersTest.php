<?php

namespace Tests\Feature;

use App\Enums\Fulfilment;
use App\Enums\Role;
use App\Exceptions\OrderNotFeasible;
use App\Mail\OrderEmail;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\RescheduleProposal;
use App\Models\ShopSetting;
use App\Models\User;
use App\Services\Feasibility;
use App\Services\RescheduleOrders;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * What a change of the owner's calendar does to the orders already placed (plan 17, C-010, D-024, Q-023): each one that no
 * longer fits gets the nearest free day and waits for its customer; one already being made becomes a pickup, or keeps
 * its day open. Today is Wednesday 6 January 2027: made today is due on Thursday the 7th.
 */
class RescheduleOrdersTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Mail::fake();
        $this->as(Role::Owner);
    }

    private function as(Role $role): void
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();
        $this->actingAs($user->fresh());
    }

    /** An order handed over on $date, made the day before; one cake unless $items says otherwise. */
    private function order(string $date, array $over = [], array $items = [[]]): Order
    {
        $order = Order::factory()->create($over + ['fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day"))]);
        foreach ($items as $item) {
            OrderItem::factory()->create(['order_id' => $order->id] + $item);
        }

        return $order;
    }

    private function delivery(array $over = []): array
    {
        return $over + ['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Sibiu'];
    }

    private function preview(array $days, array $moves = [], array $over = []): TestResponse
    {
        return $this->postJson('/api/calendar/preview', $over + ['days' => $days, 'moves' => $moves]);
    }

    private function save(array $days, array $moves = [], array $pickups = [], array $over = []): TestResponse
    {
        return $this->putJson('/api/calendar', $over + ['days' => $days, 'moves' => $moves, 'pickups' => $pickups]);
    }

    /** Saves what the preview shows, as the screen does. */
    private function saveAsShown(array $days, array $moves = []): TestResponse
    {
        $plan = $this->preview($days, $moves)->assertOk()->json();

        return $this->save($days, array_map(fn (array $move) => ['order' => $move['order'], 'date' => $move['date']], $plan['moves']), array_column($plan['pickups'], 'order'));
    }

    /** @return array<int, string> the proposed day by order */
    private function proposed(TestResponse $response): array
    {
        return array_column($response->json('moves'), 'date', 'order');
    }

    private function capacity(string $date, int $cakes): void
    {
        CalendarDay::query()->firstOrCreate(['date' => $date])
            ->capacities()->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => $cakes]);
    }

    private function assertNothingMoved(Order ...$orders): void
    {
        foreach ($orders as $order) {
            $this->assertEquals($order->fresh()->only(['status', 'fulfilment', 'fulfilment_date']), $order->only(['status', 'fulfilment', 'fulfilment_date']));
        }
        $this->assertDatabaseEmpty('reschedule_proposals');
        $this->assertSame(0, CalendarDay::query()->where(fn ($q) => $q->where('is_closed', true)->orWhere('is_no_delivery', true))->count());
        Mail::assertNothingQueued();
    }

    private function assertEmailed(Order $order, string $kind): void
    {
        $this->assertCount(1, Mail::queued(OrderEmail::class, fn (OrderEmail $mail) => $mail->kind === $kind && $mail->order->is($order)), "order {$order->id}: {$kind}");
    }

    // --- what the owner is shown ---

    public function test_only_the_owner_sees_what_a_change_does(): void
    {
        foreach ([Role::Customer, Role::Confectioner, Role::Courier] as $role) {
            $this->as($role);
            $this->preview([])->assertForbidden();
        }
        $this->app['auth']->forgetGuards();
        $this->preview([])->assertUnauthorized();
    }

    public function test_a_day_to_be_closed_moves_what_is_due_on_it_and_what_is_made_on_it_and_saves_nothing(): void
    {
        $product = Product::factory()->create(['name' => 'Tort de probă']);
        $due = $this->order('2027-01-16', $this->delivery(), [['product_id' => $product->id, 'weight_g' => 2000]]);
        $made = $this->order('2027-01-17');
        $other = $this->order('2027-01-15');

        $response = $this->preview([['date' => '2027-01-16', 'closed' => true]])->assertOk();

        // Friday 15 is a day away from Saturday 16; from Sunday 17 both 15 and 19 are two days away, as 18 is a Monday.
        $this->assertSame([$due->id => '2027-01-15', $made->id => '2027-01-15'], $this->proposed($response));
        $response->assertJson(['pickups' => [], 'making' => [], 'no_date' => [], 'collect' => []]);
        $first = $response->json('moves.0');
        $this->assertSame(
            ['delivery', null, '2027-01-16', 'closed', [['name' => 'Tort de probă', 'weight_g' => 2000, 'boxes' => null, 'pieces' => null]]],
            [$first['fulfilment'], $first['zone'], $first['from'], $first['reason'], $first['items']],
        );
        // Every day it could go to, with its hours and the last day for an answer: the one before the production day.
        $options = array_column($first['options'], null, 'date');
        $this->assertSame(['date' => '2027-01-15', 'from' => '12:00', 'to' => '15:00', 'answer_until' => '2027-01-13'], $options['2027-01-15']);
        $this->assertSame(['10:00', '13:00'], [$options['2027-01-10']['from'], $options['2027-01-10']['to']]);
        $this->assertSame(['2027-01-08', '2027-03-07'], [array_key_first($options), array_key_last($options)]);
        // Neither a Monday, nor its own day, nor the day made on the closed one.
        $this->assertSame([], array_intersect(['2027-01-11', '2027-01-16', '2027-01-17'], array_keys($options)));
        $this->assertNothingMoved($due, $made, $other);
    }

    public function test_the_nearest_day_can_be_a_later_one(): void
    {
        $order = $this->order('2027-01-08');

        // The 7th is too soon, the 9th would be made on the closed day.
        $this->assertSame([$order->id => '2027-01-10'], $this->proposed($this->preview([['date' => '2027-01-08', 'closed' => true]])));
    }

    public function test_a_proposed_day_always_leaves_a_day_to_answer(): void
    {
        ShopSetting::query()->sole()->update(['notice_days' => 1]);
        $order = $this->order('2027-01-08');

        // With one day of notice the 7th can be ordered, but it is made today.
        $response = $this->preview([['date' => '2027-01-08', 'closed' => true]]);

        $this->assertNotContains('2027-01-07', array_column($response->json('moves.0.options'), 'date'));
        $this->assertSame([$order->id => '2027-01-10'], $this->proposed($response));
    }

    public function test_without_deliveries_only_the_deliveries_move(): void
    {
        $delivery = $this->order('2027-01-16', $this->delivery());
        $this->order('2027-01-16');

        $response = $this->preview([['date' => '2027-01-16', 'no_delivery' => true]])->assertOk();

        $this->assertSame([$delivery->id => '2027-01-15'], $this->proposed($response));
        $this->assertSame('no_delivery', $response->json('moves.0.reason'));
    }

    public function test_a_full_delivery_window_is_not_proposed(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->order('2027-01-15', $this->delivery());
        }
        $delivery = $this->order('2027-01-16', $this->delivery());

        $this->assertSame([$delivery->id => '2027-01-17'], $this->proposed($this->preview([['date' => '2027-01-16', 'no_delivery' => true]])));
    }

    public function test_over_a_lowered_capacity_the_orders_placed_last_move(): void
    {
        $this->order('2027-01-16', [], [[], []]);
        $second = $this->order('2027-01-16');
        $third = $this->order('2027-01-16', [], [[], []]);
        $this->order('2027-01-16', [], [['product_id' => Product::factory()->box()->create()->id, 'weight_g' => null, 'boxes' => 1]]); // no cake

        // 5 cakes: to fit 3 the third order goes, to fit 2 the second as well.
        $this->assertSame([$third->id], array_keys($this->proposed($this->preview([['date' => '2027-01-15', 'capacity' => ['cake' => 3]]]))));
        $response = $this->preview([['date' => '2027-01-15', 'capacity' => ['cake' => 2]]]);
        $this->assertSame([$second->id, $third->id], array_keys($this->proposed($response)));
        $this->assertSame(['capacity', '2027-01-16'], [$response->json('moves.0.reason'), $response->json('moves.0.from')]);
    }

    public function test_boxes_that_share_a_limit_are_counted_together(): void
    {
        $box = fn (string $key) => ['product_id' => Product::factory()->box()->create(['category_id' => Category::query()->where('key', $key)->value('id')])->id, 'weight_g' => null, 'boxes' => 10, 'units' => 10];
        $this->order('2027-01-16', [], [$box('prajituri')]);
        $tarts = $this->order('2027-01-16', [], [$box('tarte')]);

        $this->assertSame([$tarts->id], array_keys($this->proposed($this->preview([['date' => '2027-01-15', 'capacity' => ['prajituri' => 15]]]))));
    }

    public function test_a_day_already_over_its_capacity_is_made_to_fit_without_another_change(): void
    {
        $this->order('2027-01-16');
        $last = $this->order('2027-01-16');
        $this->capacity('2027-01-15', 1);

        $this->assertSame([$last->id], array_keys($this->proposed($this->preview([['date' => '2027-01-15']]))));
        $this->saveAsShown([['date' => '2027-01-15']])->assertOk();

        $this->assertSame('waiting_for_customer', $last->fresh()->status->value);
    }

    public function test_orders_that_move_together_do_not_take_the_same_last_place(): void
    {
        $this->capacity('2027-01-14', 1);
        $first = $this->order('2027-01-16');
        $second = $this->order('2027-01-16');

        // One place is left for Friday 15: the order placed first gets it. Sunday 17 is made on the closed day.
        $response = $this->preview([['date' => '2027-01-16', 'closed' => true]]);

        $this->assertSame([$first->id => '2027-01-15', $second->id => '2027-01-14'], $this->proposed($response));
        // The other one cannot be changed to Friday while the first is there.
        $this->assertNotContains('2027-01-15', array_column($response->json('moves.1.options'), 'date'));
    }

    public function test_a_day_the_owner_chose_is_kept_and_the_others_go_around_it(): void
    {
        $this->capacity('2027-01-14', 1);
        $first = $this->order('2027-01-16');
        $second = $this->order('2027-01-16');
        $close = [['date' => '2027-01-16', 'closed' => true]];

        $response = $this->preview($close, [['order' => $second->id, 'date' => '2027-01-15']]);
        $this->assertSame([$first->id => '2027-01-14', $second->id => '2027-01-15'], $this->proposed($response));

        // One that cannot be is replaced by the nearest: a Monday.
        $this->assertSame('2027-01-15', $this->proposed($this->preview($close, [['order' => $first->id, 'date' => '2027-01-18']]))[$first->id]);
    }

    public function test_an_order_without_a_free_day_in_the_next_60_is_named_and_nothing_can_be_saved(): void
    {
        $this->capacity('2027-01-15', 20);
        Category::query()->where('key', 'cake')->update(['default_capacity' => 1]);
        $big = $this->order('2027-01-16', [], [[], []]);
        $close = [['date' => '2027-01-16', 'closed' => true]];

        $this->preview($close)->assertOk()->assertJson(['moves' => [], 'no_date' => [['order' => $big->id, 'date' => '2027-01-16']]]);
        $this->save($close)->assertConflict()->assertJsonPath('no_date.0.order', $big->id);

        $this->assertNothingMoved($big);
    }

    // --- saving ---

    public function test_saving_moves_each_order_at_once_and_asks_its_customer(): void
    {
        $order = $this->order('2027-01-16', $this->delivery(['phone' => '0722 000 000', 'user_id' => User::factory()->create(['name' => 'Ana Pop'])->id]), [['produced_at' => now()]]);

        $saved = $this->saveAsShown([['date' => '2027-01-16', 'closed' => true]])->assertOk()->json();

        $moved = $order->fresh();
        $this->assertSame(['waiting_for_customer', '2027-01-15', '2027-01-14'], [$moved->status->value, $moved->fulfilment_date->toDateString(), $moved->production_date->toDateString()]);
        // Made fresh for the new day.
        $this->assertNull($moved->items()->sole()->produced_at);
        $proposal = RescheduleProposal::query()->sole();
        $this->assertSame([$order->id, '2027-01-16', '2027-01-15', 'closed', 'open', null],
            [$proposal->order_id, $proposal->original_date->toDateString(), $proposal->proposed_date->toDateString(), $proposal->reason, $proposal->status, $proposal->answered_at]);
        Mail::assertQueuedCount(1);
        $this->assertEmailed($order, 'proposal');
        $this->assertTrue(CalendarDay::query()->find('2027-01-16')->is_closed);

        // The days it left and took come back as they are now, and who still has to answer.
        $days = array_column($saved['days'], null, 'date');
        $this->assertSame(['2027-01-14', '2027-01-15', '2027-01-16'], array_keys($days));
        $this->assertSame([1, 0, [$order->id], []], [$days['2027-01-14']['capacity'][0]['used'], $days['2027-01-15']['capacity'][0]['used'], $days['2027-01-15']['deliveries'], $days['2027-01-16']['deliveries']]);
        $waiting = [['order' => $order->id, 'name' => 'Ana Pop', 'phone' => '0722 000 000', 'from' => '2027-01-16', 'date' => '2027-01-15', 'answer_until' => '2027-01-13']];
        $this->assertSame($waiting, $saved['waiting']);
        $response = $this->getJson('/api/calendar')->assertOk();
        $this->assertSame($waiting, $response->json('waiting'));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    public function test_a_waiting_order_holds_its_place_on_the_new_day(): void
    {
        $this->capacity('2027-01-14', 1);
        $this->order('2027-01-16');
        $this->saveAsShown([['date' => '2027-01-16', 'closed' => true]])->assertOk();

        $this->expectException(OrderNotFeasible::class);
        app(Feasibility::class)->check('2027-01-15', Fulfilment::Pickup, ['cake' => 1]);
    }

    public function test_the_day_the_owner_chose_is_the_one_proposed(): void
    {
        $order = $this->order('2027-01-16');

        $this->saveAsShown([['date' => '2027-01-16', 'closed' => true]], [['order' => $order->id, 'date' => '2027-01-20']])->assertOk();

        $this->assertSame('2027-01-20', $order->fresh()->fulfilment_date->toDateString());
    }

    public function test_an_order_placed_meanwhile_stops_the_save_and_comes_with_a_new_list(): void
    {
        $shown = $this->order('2027-01-16');
        $close = [['date' => '2027-01-16', 'closed' => true]];
        $moves = [['order' => $shown->id, 'date' => $this->proposed($this->preview($close))[$shown->id]]];
        $new = $this->order('2027-01-16');

        $response = $this->save($close, $moves, over: ['notice_days' => 5])->assertConflict()->assertJsonPath('message', 'has_orders');

        $this->assertSame([$shown->id, $new->id], array_keys($this->proposed($response)));
        $this->assertSame([$shown->id, $new->id], $response->json('days.0.pickups'));
        $this->assertSame(2, ShopSetting::query()->sole()->notice_days);
        $this->assertNothingMoved($shown, $new);
    }

    public function test_a_refused_save_still_offers_every_free_day(): void
    {
        $shown = $this->order('2027-01-16', $this->delivery());
        $close = [['date' => '2027-01-16', 'closed' => true]];
        $moves = [['order' => $shown->id, 'date' => $this->proposed($this->preview($close))[$shown->id]]];
        $new = $this->order('2027-01-16');

        $response = $this->save($close, $moves)->assertConflict();

        $this->assertEquals($this->preview($close)->json('moves'), $response->json('moves'));
        $this->assertNotEmpty($response->json('moves.1.options'));
        $this->assertNothingMoved($shown, $new);
    }

    public function test_while_the_days_are_held_the_other_free_days_are_not_looked_for(): void
    {
        $order = $this->order('2027-01-16', $this->delivery());
        $days = [['date' => '2027-01-16', 'busy' => false, 'closed' => true, 'no_delivery' => false]];
        $now = app(Feasibility::class)->calendar('2027-01-16', '2027-01-16');

        $plan = app(RescheduleOrders::class)->plan([], $days, $now, [], held: true);

        // Only the nearest day: the save compares it with the one the owner saw; the others are for the screen.
        $this->assertSame([[$order->id, '2027-01-15', []]], array_map(fn (array $move) => [$move['order']->id, $move['date'], $move['options']], $plan['moves']));
    }

    public function test_an_order_cancelled_or_a_day_filled_meanwhile_stops_the_save_too(): void
    {
        $order = $this->order('2027-01-16');
        $gone = $this->order('2027-01-16', ['status' => 'cancelled']);
        $close = [['date' => '2027-01-16', 'closed' => true]];

        $this->save($close, [['order' => $order->id, 'date' => '2027-01-15'], ['order' => $gone->id, 'date' => '2027-01-15']])->assertConflict();
        $this->capacity('2027-01-14', 1);
        $this->order('2027-01-15');
        $this->assertSame([$order->id => '2027-01-14'], $this->proposed($this->save($close, [['order' => $order->id, 'date' => '2027-01-15']])->assertConflict()));

        $this->assertNothingMoved($order);
    }

    public function test_a_day_changed_again_replaces_the_proposal_and_keeps_the_day_the_customer_chose(): void
    {
        $order = $this->order('2027-01-16');
        $this->saveAsShown([['date' => '2027-01-16', 'closed' => true]])->assertOk();

        $this->saveAsShown([['date' => '2027-01-15', 'closed' => true]])->assertOk();

        // Nearest to the 16th, the day the customer chose: the 14th, as the 17th is made on a closed day.
        $this->assertSame('2027-01-14', $order->fresh()->fulfilment_date->toDateString());
        $proposals = RescheduleProposal::query()->orderBy('id')->get();
        $this->assertSame(['declined', 'open'], $proposals->pluck('status')->all());
        $this->assertSame(['2027-01-16', '2027-01-16'], $proposals->map(fn ($p) => $p->original_date->toDateString())->all());
        $this->assertSame([null, null], $proposals->pluck('answered_at')->all());
        $this->assertCount(1, $this->getJson('/api/calendar')->json('waiting'));
    }

    // --- already being made ---

    public function test_a_delivery_already_being_made_becomes_a_pickup_the_same_day(): void
    {
        $order = $this->order('2027-01-07', $this->delivery(['status' => 'in_production']));
        $stop = [['date' => '2027-01-07', 'no_delivery' => true]];

        $response = $this->preview($stop)->assertOk();
        $this->assertSame([], $response->json('moves'));
        $this->assertSame([$order->id, '2027-01-07', '10:00', '18:00'], [$response->json('pickups.0.order'), $response->json('pickups.0.date'), $response->json('pickups.0.from'), $response->json('pickups.0.to')]);
        // Not without the owner having seen it.
        $this->save($stop)->assertConflict()->assertJsonPath('pickups.0.order', $order->id);
        $this->assertNothingMoved($order);

        $this->save($stop, [], [$order->id])->assertOk()->assertJsonPath('waiting', []);

        $order->refresh();
        $this->assertSame(['in_production', 'pickup', '2027-01-07', null, null, true],
            [$order->status->value, $order->fulfilment->value, $order->fulfilment_date->toDateString(), $order->address, $order->geocode_id, $order->pickup_instead]);
        $this->assertDatabaseEmpty('reschedule_proposals');
        Mail::assertQueuedCount(1);
        $this->assertEmailed($order, 'pickup_instead');
    }

    public function test_todays_delivery_is_ready_for_pickup_at_once_and_emailed_once(): void
    {
        $order = $this->order('2027-01-06', $this->delivery(['status' => 'in_production']));

        $this->saveAsShown([['date' => '2027-01-06', 'no_delivery' => true]])->assertOk();
        $this->travelTo('2027-01-06 10:00:00');
        $this->artisan('orders:advance')->assertSuccessful();

        $this->assertSame('ready_for_pickup', $order->fresh()->status->value);
        Mail::assertQueuedCount(1);
    }

    /** @return array<string, array{string}> */
    public static function withTheCourier(): array
    {
        return ['on the way' => ['on_the_way'], 'not delivered' => ['unfulfilled']];
    }

    #[DataProvider('withTheCourier')]
    public function test_a_delivery_the_courier_already_has_stays_as_it_is(string $status): void
    {
        $order = $this->order('2027-01-06', $this->delivery(['status' => $status]));

        $this->saveAsShown([['date' => '2027-01-06', 'no_delivery' => true]])->assertOk();

        $this->assertSame([$status, 'delivery'], [$order->fresh()->status->value, $order->fresh()->fulfilment->value]);
        Mail::assertNothingQueued();
    }

    public function test_a_day_whose_orders_are_already_being_made_cannot_be_closed(): void
    {
        $making = $this->order('2027-01-07');
        $later = $this->order('2027-01-08');
        $close = [['date' => '2027-01-07', 'closed' => true]];

        $response = $this->preview($close)->assertOk()->assertJsonPath('making', [['order' => $making->id, 'date' => '2027-01-07']]);
        $this->save($close, array_map(fn (array $m) => ['order' => $m['order'], 'date' => $m['date']], $response->json('moves')))->assertConflict();

        $this->assertNothingMoved($making, $later);
    }

    public function test_todays_capacity_can_be_lowered_and_what_is_being_made_stays(): void
    {
        $orders = [$this->order('2027-01-07'), $this->order('2027-01-07')];

        $this->saveAsShown([['date' => '2027-01-06', 'capacity' => ['cake' => 1]]])->assertOk();

        $this->assertNothingMoved(...$orders);
    }

    // --- orders still to be collected (D-020) ---

    public function test_closing_the_last_day_to_collect_an_order_tells_its_customer_the_new_one(): void
    {
        $today = $this->order('2027-01-06', ['status' => 'ready_for_pickup']);
        $close = [['date' => '2027-01-07', 'closed' => true]];

        $this->preview($close)->assertOk()->assertJsonPath('collect', [['orders' => 1, 'date' => '2027-01-06', 'was' => '2027-01-07', 'until' => '2027-01-08']]);
        $this->save($close)->assertOk();

        Mail::assertQueuedCount(1);
        $this->assertEmailed($today, 'new_pickup_day');
        $this->assertSame('ready_for_pickup', $today->fresh()->status->value);
    }

    public function test_yesterdays_uncollected_order_waits_past_a_shop_closed_today(): void
    {
        $yesterday = $this->order('2027-01-05', ['status' => 'ready_for_pickup']);
        $this->order('2027-01-03', ['status' => 'ready_for_pickup']); // over since Tuesday
        $close = [['date' => '2027-01-06', 'closed' => true]];

        $this->preview($close)->assertJsonPath('collect', [['orders' => 1, 'date' => '2027-01-05', 'was' => '2027-01-06', 'until' => '2027-01-07']]);
        $this->save($close)->assertOk();

        Mail::assertQueuedCount(1);
        $this->assertEmailed($yesterday, 'new_pickup_day');
    }

    public function test_closing_a_later_day_says_nothing_to_who_can_still_collect(): void
    {
        $this->order('2027-01-06', ['status' => 'ready_for_pickup']);

        $this->preview([['date' => '2027-01-08', 'closed' => true]])->assertJsonPath('collect', []);
        $this->save([['date' => '2027-01-08', 'closed' => true]])->assertOk();

        Mail::assertNothingQueued();
    }

    // --- what is sent ---

    #[DataProvider('invalidMoves')]
    public function test_invalid_moves_are_refused(array $body, string $field, string $code): void
    {
        $response = $this->putJson('/api/calendar', $body + ['days' => []])->assertUnprocessable();

        $this->assertSame([$code], $response->json('errors')[$field] ?? null, $response->getContent());
    }

    /** @return array<string, array{array<string, mixed>, string, string}> */
    public static function invalidMoves(): array
    {
        return [
            'no order' => [['moves' => [['date' => '2027-01-15']]], 'moves.0.order', 'required'],
            'an order that is a word' => [['moves' => [['order' => 'a', 'date' => '2027-01-15']]], 'moves.0.order', 'invalid'],
            'no day' => [['moves' => [['order' => 1]]], 'moves.0.date', 'required'],
            'a day that is not one' => [['moves' => [['order' => 1, 'date' => 'marți']]], 'moves.0.date', 'invalid'],
            'a day that has passed' => [['moves' => [['order' => 1, 'date' => '2027-01-05']]], 'moves.0.date', 'invalid'],
            'a day past the 60' => [['moves' => [['order' => 1, 'date' => '2027-03-08']]], 'moves.0.date', 'invalid'],
            'the same order twice' => [['moves' => [['order' => 1, 'date' => '2027-01-15'], ['order' => 1, 'date' => '2027-01-15']]], 'moves.0.order', 'invalid'],
            'pickups that are no list' => [['pickups' => 'toate'], 'pickups', 'invalid'],
            'a pickup that is a word' => [['pickups' => ['a']], 'pickups.0', 'invalid'],
        ];
    }
}
