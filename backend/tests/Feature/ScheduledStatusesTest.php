<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Mail\OrderEmail;
use App\Models\CalendarDay;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * Statuses set by the clock (plan 14, D-013, D-020, D-026): at 10:00 what is made today is "in production" and today's
 * pickups are "ready for pickup", each with its email; an uncollected order waits one more open day. Today is Wednesday
 * 6 January 2027.
 */
class ScheduledStatusesTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo('2027-01-06 10:00:00');
        Mail::fake();
    }

    private function order(string $date, array $over = []): Order
    {
        $order = Order::factory()->create($over + [
            'fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day")),
        ]);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => Product::factory()->create(['name' => 'Tort de probă'])->id, 'weight_g' => 2000]);

        return $order;
    }

    private function delivery(array $over = []): array
    {
        return $over + ['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Sibiu'];
    }

    private function advance(): void
    {
        $this->artisan('orders:advance')->assertSuccessful();
    }

    private function statusOf(Order $order): string
    {
        return $order->fresh()->status->value;
    }

    private function assertEmailed(Order $order, string $kind): void
    {
        $this->assertCount(1, Mail::queued(OrderEmail::class, fn (OrderEmail $mail) => $mail->kind === $kind && $mail->order->is($order)));
    }

    // --- at 10:00 ---

    public function test_at_ten_todays_production_and_todays_pickups_move_and_each_customer_gets_one_email(): void
    {
        $made = $this->order('2027-01-07');
        $madeForDelivery = $this->order('2027-01-07', $this->delivery());
        $pickup = $this->order('2027-01-06', ['status' => 'in_production']);
        $missed = $this->order('2027-01-06'); // the scheduler was off yesterday

        $this->travelTo('2027-01-06 09:59:59');
        $this->advance();
        $this->assertSame(['confirmed', 'confirmed', 'in_production', 'confirmed'], array_map($this->statusOf(...), [$made, $madeForDelivery, $pickup, $missed]));
        Mail::assertNothingQueued();

        $this->travelTo('2027-01-06 10:00:00');
        $this->advance();
        $this->assertSame(['in_production', 'in_production', 'ready_for_pickup', 'ready_for_pickup'], array_map($this->statusOf(...), [$made, $madeForDelivery, $pickup, $missed]));

        $this->travelTo('2027-01-06 10:05:00');
        $this->advance();
        Mail::assertQueued(OrderEmail::class, 4);
        $this->assertEmailed($made, 'in_production');
        $this->assertEmailed($madeForDelivery, 'in_production');
        $this->assertEmailed($pickup, 'ready');
        $this->assertEmailed($missed, 'ready');
    }

    public function test_a_run_missed_at_ten_is_made_up_for_later_the_same_day(): void
    {
        $made = $this->order('2027-01-07');
        $this->travelTo('2027-01-06 14:20:00');

        $this->advance();

        $this->assertSame('in_production', $this->statusOf($made));
        $this->assertEmailed($made, 'in_production');
    }

    /** @return array<string, array{string, array<string, string>}> */
    public static function leftAlone(): array
    {
        $delivery = ['fulfilment' => 'delivery', 'address' => 'x'];

        return [
            'made tomorrow' => ['2027-01-08', []],
            'made yesterday, delivered today' => ['2027-01-06', $delivery + ['status' => 'in_production']],
            'on the way' => ['2027-01-06', $delivery + ['status' => 'on_the_way']],
            'a failed delivery' => ['2027-01-06', $delivery + ['status' => 'unfulfilled']],
            'picked up already' => ['2027-01-06', ['status' => 'picked_up']],
            'cancelled, made today' => ['2027-01-07', ['status' => 'cancelled']],
            'cancelled, picked up today' => ['2027-01-06', ['status' => 'cancelled']],
            'waiting for the customer, made today' => ['2027-01-07', ['status' => 'waiting_for_customer']],
            'waiting for the customer, picked up today' => ['2027-01-06', ['status' => 'waiting_for_customer']],
            'a pickup of yesterday' => ['2027-01-05', []],
        ];
    }

    #[DataProvider('leftAlone')]
    public function test_other_orders_are_left_alone(string $date, array $over): void
    {
        $order = $this->order($date, $over);

        $this->advance();

        $this->assertSame($over['status'] ?? 'confirmed', $this->statusOf($order));
        Mail::assertNothingQueued();
    }

    public function test_both_jobs_are_on_the_schedule(): void
    {
        $jobs = collect(app(Schedule::class)->events())->mapWithKeys(fn ($event) => [preg_replace('/^.*artisan\W+/', '', $event->command) => $event->expression])->all();

        $this->assertSame('*/5 * * * *', $jobs['orders:advance'] ?? null);
        $this->assertSame('30 3 * * *', $jobs['photos:delete-old'] ?? null);
    }

    /** @return array<string, array{string}> */
    public static function jobs(): array
    {
        return ['the statuses' => ['orders:advance'], 'the photos' => ['photos:delete-old']];
    }

    #[DataProvider('jobs')]
    public function test_what_a_job_says_reaches_the_log_only_when_it_fails(string $command): void
    {
        $event = collect(app(Schedule::class)->events())->first(fn ($event) => str_contains($event->command, $command));
        $this->assertStringStartsWith(storage_path('logs/'), $event->output, 'its output is thrown away');
        $event->sendOutputTo(tempnam(sys_get_temp_dir(), 'job'));
        file_put_contents($event->output, 'what went wrong');
        Log::spy();

        $event->finish(app(), 0);
        Log::shouldNotHaveReceived('error');
        $event->finish(app(), 1);
        Log::shouldHaveReceived('error')->once()->with('Scheduled job failed: what went wrong');

        unlink($event->output);
    }

    // --- the emails (DS-cake-email: in-production, ready, ready-sunday) ---

    public function test_the_in_production_email(): void
    {
        $order = $this->order('2027-01-07', $this->delivery(['user_id' => User::factory()->create(['name' => 'Ana'])->id, 'status' => 'in_production']));

        $mail = new OrderEmail($order, 'in_production');

        $mail->assertHasSubject("Comanda nr. {$order->id} e în producție");
        $mail->assertSeeInOrderInHtml(['Comanda e în producție', 'Bună, Ana! Azi pregătim comanda ta.', 'Livrare', 'joi, 7 ianuarie, 12:00 – 15:00',
            'Strada Exemplu 1, Sibiu', 'Tort de probă, 2,0 kg', 'Plătești la livrare. Prețul final', 'Vezi comanda'], false);
        $mail->assertDontSeeInHtml('O poți modifica', false);
    }

    /** @return array<string, array{string, string, string|null}> */
    public static function readyDays(): array
    {
        return [
            'the next day' => ['2027-01-06', 'azi, miercuri, 6 ianuarie, până la 18:00, sau mâine, până la 18:00', null],
            'a Saturday, then the shorter Sunday' => ['2027-01-09', 'azi, sâmbătă, 9 ianuarie, până la 18:00, sau mâine, până la 14:00', null],
            'a Sunday, then Tuesday' => ['2027-01-10', 'azi, duminică, 10 ianuarie, până la 14:00, sau marți, 12 ianuarie, până la 18:00', null],
            'before a closed day' => ['2027-01-06', 'azi, miercuri, 6 ianuarie, până la 18:00, sau vineri, 8 ianuarie, până la 18:00', '2027-01-07'],
        ];
    }

    #[DataProvider('readyDays')]
    public function test_the_ready_email_says_until_when_today_and_on_the_next_open_day(string $day, string $when, ?string $closed): void
    {
        if ($closed !== null) {
            CalendarDay::query()->create(['date' => $closed, 'is_closed' => true]);
        }
        $order = $this->order($day, ['user_id' => User::factory()->create(['name' => 'Ana'])->id, 'status' => 'ready_for_pickup']);

        $mail = new OrderEmail($order, 'ready');

        $mail->assertHasSubject("Comanda nr. {$order->id} e gata de ridicare");
        $mail->assertSeeInOrderInHtml(['Comanda e gata de ridicare', 'Bună, Ana! Comanda ta te așteaptă la cofetărie.', 'Ridicare', $when,
            'Cofetăria Doi Frați, Strada Octav Doicescu nr. 2, Cisnădie', 'Plătești la ridicare. Prețul final', 'Vezi comanda'], false);
        $mail->assertDontSeeInHtml('O poți modifica', false);
        $mail->assertSeeInText($when, false);
    }

    // --- the day after: "Comenzile mele" ---

    private function mine(Order $order): array
    {
        return $this->actingAs($order->user->fresh())->getJson('/api/orders')->assertOk()->json('orders.0');
    }

    public function test_an_uncollected_order_can_be_collected_the_next_day_then_it_is_finished(): void
    {
        $order = $this->order('2027-01-06', ['status' => 'ready_for_pickup']);
        $this->assertFalse($this->mine($order)['finished']);
        $this->assertArrayNotHasKey('collect', $this->mine($order));

        $this->travelTo('2027-01-07 23:59:00');
        $this->assertFalse($this->mine($order)['finished']);
        $this->assertSame(['date' => '2027-01-07', 'until' => '18:00', 'today' => true], $this->mine($order)['collect']);

        $this->travelTo('2027-01-08 00:00:00');
        $this->assertTrue($this->mine($order)['finished']);
        $this->assertArrayNotHasKey('collect', $this->mine($order));
        $this->assertSame('ready_for_pickup', $this->mine($order)['status']);
    }

    public function test_a_sunday_order_waits_over_the_closed_monday_until_tuesday(): void
    {
        $order = $this->order('2027-01-10', ['status' => 'ready_for_pickup']);

        $this->travelTo('2027-01-11 12:00:00');
        $this->assertSame(['date' => '2027-01-12', 'until' => '18:00', 'today' => false], $this->mine($order)['collect']);
        $this->travelTo('2027-01-12 12:00:00');
        $this->assertTrue($this->mine($order)['collect']['today']);
        $this->travelTo('2027-01-13 00:00:00');
        $this->assertTrue($this->mine($order)['finished']);
    }

    /** @return array<string, array{string}> */
    public static function missedByTheClock(): array
    {
        return ['made, not marked ready' => ['in_production'], 'never moved' => ['confirmed']];
    }

    #[DataProvider('missedByTheClock')]
    public function test_a_pickup_the_clock_missed_all_day_can_still_be_collected_the_next_day(string $status): void
    {
        $order = $this->order('2027-01-06', ['status' => $status]);

        $this->travelTo('2027-01-07 11:00:00');
        $this->assertFalse($this->mine($order)['finished']);
        $this->assertSame(['date' => '2027-01-07', 'until' => '18:00', 'today' => true], $this->mine($order)['collect']);
        $this->owner();
        $this->assertSame([$order->id], array_column($this->getJson('/api/pickups')->json('orders'), 'id'));
        $this->putJson("/api/pickups/{$order->id}", ['picked_up' => true])->assertOk()->assertJson(['since' => '2027-01-06']);
        $this->putJson("/api/pickups/{$order->id}", ['picked_up' => false])->assertOk();
        $this->assertSame($status, $this->statusOf($order));

        $this->travelTo('2027-01-08 11:00:00');
        $this->assertTrue($this->mine($order)['finished']);
        $this->owner();
        $this->assertSame([], $this->getJson('/api/pickups')->json('orders'));
    }

    public function test_a_delivery_of_yesterday_is_never_a_late_pickup(): void
    {
        $order = $this->order('2027-01-05', $this->delivery(['status' => 'in_production']));

        $this->assertTrue($this->mine($order)['finished']);
        $this->assertArrayNotHasKey('collect', $this->mine($order));
        $this->owner();
        $this->assertSame([], $this->getJson('/api/pickups')->json('orders'));
    }

    // --- the day after: the owner's list (D-025) ---

    private function owner(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => Role::Owner])->save();
        $this->actingAs($user->fresh());
    }

    public function test_the_owner_sees_uncollected_orders_of_the_last_open_day_first_with_their_day(): void
    {
        $today = $this->order('2027-01-06', ['status' => 'ready_for_pickup']);
        $yesterday = $this->order('2027-01-05', ['status' => 'ready_for_pickup']);
        $this->order('2027-01-05', $this->delivery(['status' => 'unfulfilled'])); // same day only (D-017)
        $this->order('2027-01-05', ['status' => 'cancelled']);
        $this->order('2027-01-03', ['status' => 'ready_for_pickup']); // Sunday: until Tuesday
        $this->owner();

        $orders = $this->getJson('/api/pickups')->assertOk()->json('orders');

        $this->assertSame([$yesterday->id, $today->id], array_column($orders, 'id'));
        $this->assertSame('2027-01-05', $orders[0]['since']);
        $this->assertArrayNotHasKey('since', $orders[1]);
    }

    public function test_closed_days_are_skipped_and_nothing_can_be_collected_on_one(): void
    {
        CalendarDay::query()->create(['date' => '2027-01-13', 'is_closed' => true]); // Wednesday
        $order = $this->order('2027-01-12', ['status' => 'ready_for_pickup']);
        $this->owner();

        $this->travelTo('2027-01-13 11:00:00');
        $this->assertSame([], $this->getJson('/api/pickups')->json('orders'));
        $this->putJson("/api/pickups/{$order->id}", ['picked_up' => true])->assertNotFound();

        $this->travelTo('2027-01-14 11:00:00');
        $this->assertSame([$order->id], array_column($this->getJson('/api/pickups')->json('orders'), 'id'));
        $this->travelTo('2027-01-15 11:00:00');
        $this->assertSame([], $this->getJson('/api/pickups')->json('orders'));
    }

    public function test_a_late_pickup_is_marked_and_put_back_the_same_day_only(): void
    {
        $order = $this->order('2027-01-05', ['status' => 'ready_for_pickup']);
        $this->owner();
        $put = fn (bool $picked) => $this->putJson("/api/pickups/{$order->id}", ['picked_up' => $picked]);

        $put(true)->assertOk()->assertJson(['picked_up_at' => '10:00', 'since' => '2027-01-05']);
        $this->assertSame([$order->id], array_column($this->getJson('/api/pickups')->json('orders'), 'id'));
        $put(false)->assertOk()->assertJson(['picked_up_at' => null]);
        $this->assertSame('ready_for_pickup', $this->statusOf($order));
        $put(true)->assertOk();

        $this->travelTo('2027-01-07 10:00:00');
        $put(false)->assertNotFound();
        $this->assertSame([], $this->getJson('/api/pickups')->json('orders'));
    }
}
