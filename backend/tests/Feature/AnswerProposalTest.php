<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Mail\OrderEmail;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\RescheduleProposal;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * The customer's answer to another day (plan 17, C-007, D-020, D-024): accepted, changed for a third day, cancelled, or no
 * answer by midnight before the new production day. Today is Wednesday 6 January 2027; the order for Saturday the 16th is
 * proposed for Friday the 15th, made on the 14th, so it can be answered through Wednesday the 13th.
 */
class AnswerProposalTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const PROPOSED = '2027-01-15';

    private User $me;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Mail::fake();
        $this->me = User::factory()->create()->fresh();
        $this->actingAs($this->me);
    }

    private function waiting(array $over = [], array $proposal = []): Order
    {
        $order = Order::factory()->create($over + [
            'user_id' => $this->me->id, 'status' => 'waiting_for_customer', 'fulfilment_date' => self::PROPOSED, 'production_date' => '2027-01-14',
        ]);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => Product::factory()->create()->id]);
        $order->proposals()->forceCreate($proposal + ['original_date' => '2027-01-16', 'proposed_date' => self::PROPOSED, 'reason' => 'closed', 'status' => 'open']);

        return $order;
    }

    private function accept(Order $order, string $date = self::PROPOSED): TestResponse
    {
        return $this->postJson("/api/orders/{$order->id}/accept", ['date' => $date]);
    }

    /** The order sent back from the checkout, as it is but for $over. */
    private function change(Order $order, array $over = []): TestResponse
    {
        return $this->post("/api/orders/{$order->id}", ['order' => json_encode($over + [
            'fulfilment' => 'pickup', 'fulfilment_date' => $order->fulfilment_date->toDateString(), 'phone' => $order->phone,
            'items' => $order->items->map(fn (OrderItem $i) => $i->only(['id', 'product_id', 'weight_g', 'figurines']) + ['photo' => null])->all(),
        ])], ['Accept' => 'application/json']);
    }

    private function assertAnswer(Order $order, string $status, string $proposal, bool $answered = true): void
    {
        $this->assertSame($status, $order->fresh()->status->value);
        $row = RescheduleProposal::query()->where('order_id', $order->id)->sole();
        $this->assertSame([$proposal, $answered], [$row->status, $row->answered_at !== null]);
    }

    private function assertEmailedOnce(Order $order, string $kind): void
    {
        Mail::assertQueuedCount(1);
        Mail::assertQueued(OrderEmail::class, fn (OrderEmail $mail) => $mail->kind === $kind && $mail->order->is($order));
    }

    // --- what the customer sees ---

    public function test_a_waiting_order_says_which_day_it_was_for_which_is_proposed_and_until_when_to_answer(): void
    {
        $order = $this->waiting(['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Sibiu'], ['reason' => 'no_delivery']);

        $this->getJson('/api/orders')->assertOk()->assertJsonPath('orders.0.id', $order->id)
            ->assertJson(['orders' => [[
                'status' => 'waiting_for_customer', 'fulfilment_date' => self::PROPOSED, 'from' => '12:00', 'to' => '15:00',
                'can_change' => true, 'change_until' => '2027-01-13', 'finished' => false,
                'proposal' => ['date' => '2027-01-16', 'from' => '12:00', 'to' => '15:00', 'reason' => 'no_delivery'],
            ]]]);
    }

    public function test_other_orders_have_no_proposal(): void
    {
        $order = $this->waiting();
        $this->accept($order)->assertOk();

        $this->assertArrayNotHasKey('proposal', $this->getJson('/api/orders')->json('orders.0'));
        $this->assertArrayNotHasKey('unanswered', $this->getJson('/api/orders')->json('orders.0'));
    }

    public function test_an_order_picked_up_instead_of_delivered_says_so(): void
    {
        $order = Order::factory()->create(['user_id' => $this->me->id, 'status' => 'in_production', 'fulfilment_date' => '2027-01-07', 'production_date' => '2027-01-06']);
        $this->assertArrayNotHasKey('pickup_instead', $this->getJson('/api/orders')->json('orders.0'));

        $order->forceFill(['pickup_instead' => true])->save();

        $this->getJson('/api/orders')->assertJsonPath('orders.0.pickup_instead', true);
    }

    // --- accepting ---

    public function test_accepting_confirms_the_order_and_sends_the_confirmation_once(): void
    {
        $order = $this->waiting();

        $this->accept($order)->assertOk()->assertJson(['id' => $order->id, 'status' => 'confirmed', 'fulfilment_date' => self::PROPOSED, 'can_change' => true]);
        // Sent again, because the answer was lost.
        $this->accept($order)->assertOk()->assertJson(['status' => 'confirmed']);

        $this->assertAnswer($order, 'confirmed', 'accepted');
        $this->assertEmailedOnce($order, 'confirmed');
    }

    public function test_a_day_the_customer_did_not_see_is_not_accepted(): void
    {
        $order = $this->waiting();

        $this->accept($order, '2027-01-14')->assertConflict()->assertJsonPath('message', 'changed');
        $this->postJson("/api/orders/{$order->id}/accept")->assertUnprocessable()->assertJsonPath('errors.date', ['required']);

        $this->assertAnswer($order, 'waiting_for_customer', 'open', answered: false);
        Mail::assertNothingQueued();
    }

    public function test_after_midnight_before_the_new_production_day_it_is_too_late(): void
    {
        $order = $this->waiting();
        $last = $this->waiting();
        $this->travelTo('2027-01-13 23:59:59');
        $this->accept($last)->assertOk();

        $this->travelTo('2027-01-14 00:00:00');
        $this->accept($order)->assertConflict()->assertJsonPath('message', 'too_late');

        $this->assertAnswer($order, 'waiting_for_customer', 'open', answered: false);
    }

    public function test_an_order_with_nothing_to_accept_is_refused(): void
    {
        $confirmed = Order::factory()->create(['user_id' => $this->me->id, 'fulfilment_date' => self::PROPOSED, 'production_date' => '2027-01-14']);
        $cancelled = $this->waiting();
        $this->postJson("/api/orders/{$cancelled->id}/cancel")->assertOk();

        $this->accept($confirmed)->assertConflict()->assertJsonPath('message', 'too_late');
        $this->accept($cancelled)->assertConflict()->assertJsonPath('message', 'too_late');
        $this->assertSame('cancelled', $cancelled->fresh()->status->value);
    }

    public function test_only_its_customer_answers(): void
    {
        $order = $this->waiting();
        $this->actingAs(User::factory()->create()->fresh());
        $this->accept($order)->assertNotFound();
        $owner = User::factory()->create();
        $owner->forceFill(['role' => Role::Owner])->save();
        $this->actingAs($owner->fresh());
        $this->accept($order)->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->accept($order)->assertUnauthorized();

        $this->assertAnswer($order, 'waiting_for_customer', 'open', answered: false);
    }

    // --- another day, or cancelled ---

    public function test_another_day_from_the_checkout_answers_the_proposal(): void
    {
        $order = $this->waiting();

        $this->change($order, ['fulfilment_date' => '2027-01-20'])->assertOk()->assertJson(['status' => 'confirmed', 'fulfilment_date' => '2027-01-20']);

        $this->assertAnswer($order, 'confirmed', 'declined');
        $this->assertEmailedOnce($order, 'changed');
    }

    public function test_the_proposed_day_kept_in_the_checkout_is_accepted(): void
    {
        $order = $this->waiting();

        $this->change($order, ['phone' => '0733 111 222'])->assertOk()->assertJson(['status' => 'confirmed', 'fulfilment_date' => self::PROPOSED]);

        $this->assertAnswer($order, 'confirmed', 'accepted');
    }

    public function test_cancelling_answers_it_too(): void
    {
        $order = $this->waiting();

        $response = $this->postJson("/api/orders/{$order->id}/cancel")->assertOk();

        $this->assertArrayNotHasKey('unanswered', $response->json());
        $this->assertAnswer($order, 'cancelled', 'declined');
        $this->assertEmailedOnce($order, 'cancelled');
    }

    // --- no answer (D-020) ---

    public function test_without_an_answer_it_is_cancelled_at_midnight_before_the_new_production_day(): void
    {
        $order = $this->waiting();
        $order->forceFill(['request_id' => '0b0e7a52-6c0e-4a51-9a6b-6d7b8f3f8a10'])->save();
        $this->travelTo('2027-01-13 23:59:59');
        $this->artisan('orders:advance')->assertSuccessful();
        $this->assertSame('waiting_for_customer', $order->fresh()->status->value);

        $this->travelTo('2027-01-14 00:00:00');
        $this->artisan('orders:advance')->assertSuccessful();
        $this->travelTo('2027-01-14 00:05:00');
        $this->artisan('orders:advance')->assertSuccessful();

        $this->assertAnswer($order, 'cancelled', 'declined', answered: false);
        $this->assertSame(['2027-01-14 00:00:00', null], [$order->fresh()->cancelled_at->toDateTimeString(), $order->fresh()->request_id]);
        $this->assertEmailedOnce($order, 'no_answer');
        $this->getJson('/api/orders')->assertJson(['orders' => [['status' => 'cancelled', 'finished' => true, 'unanswered' => true]]]);
    }

    public function test_the_kitchen_sees_an_order_only_once_its_day_is_accepted(): void
    {
        $order = $this->waiting(['fulfilment_date' => '2027-01-08', 'production_date' => '2027-01-07'], ['proposed_date' => '2027-01-08']);
        $confectioner = User::factory()->create();
        $confectioner->forceFill(['role' => Role::Confectioner])->save();
        $confectioner = $confectioner->fresh();

        $tomorrow = $this->actingAs($confectioner)->getJson('/api/production')->assertOk()->json('days.1');
        // Its place is taken all the same.
        $this->assertSame(['2027-01-07', [], 1], [$tomorrow['date'], $tomorrow['orders'], $tomorrow['capacity'][0]['used']]);
        $this->putJson("/api/production/items/{$order->items()->value('id')}", ['part' => 'product', 'done' => true])->assertNotFound();

        $this->actingAs($this->me);
        $this->accept($order, '2027-01-08')->assertOk();
        $this->assertSame([$order->id], array_column($this->actingAs($confectioner)->getJson('/api/production')->json('days.1.orders'), 'id'));
    }
}
