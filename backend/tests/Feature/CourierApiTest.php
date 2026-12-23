<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Mail\OrderEmail;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\RouteStop;
use App\Models\User;
use App\Support\RoutePlanner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * The courier's route (contract C-009, plan 16): today's deliveries in plan 15's order, starting the route with the
 * "pe drum" email, delivered with a photo, a problem with the D-017 email. Today is Wednesday 6 January 2027, 09:00;
 * the window is 12:00-15:00 (D-011).
 */
class CourierApiTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const TODAY_DATE = '2027-01-06';

    private DeliveryZone $zone;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Storage::fake('local');
        Mail::fake();
        $this->zone = DeliveryZone::query()->create(['name' => 'Sibiu', 'polygons' => [[[[24, 45], [25, 45], [25, 46], [24, 46], [24, 45]]]]]);
    }

    private function courier(): User
    {
        $user = User::factory()->create(['name' => 'Curier']);
        $user->forceFill(['role' => Role::Courier])->save();

        return $user->fresh();
    }

    /** A delivery for today to a street $km north of the shop (2 km of straight line: 6.24 minutes); null: no point. */
    private function delivery(?float $km, array $over = [], string $date = self::TODAY_DATE): Order
    {
        $street = $km === null ? null : Geocode::query()->firstOrCreate(['query' => "strada {$km}"], [
            'lat' => RoutePlanner::SHOP[0] + $km / 111.195, 'lng' => RoutePlanner::SHOP[1], 'zone_id' => $this->zone->id,
        ]);
        $order = Order::factory()->create($over + [
            'fulfilment' => 'delivery', 'address' => "Strada {$km} nr. 1, Sibiu", 'geocode_id' => $street?->id, 'phone' => '0722 000 000',
            'fulfilment_date' => $date, 'production_date' => date('Y-m-d', strtotime("{$date} -1 day")),
        ]);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => Product::factory()->create(['name' => "Tort {$km}"])->id, 'weight_g' => 2000]);

        return $order;
    }

    private function photo(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('a.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
    }

    // --- before the start ---

    public function test_todays_route_lists_the_deliveries_in_route_order_with_times_before_the_start(): void
    {
        $c = $this->delivery(6);
        $a = $this->delivery(2, ['recipient_name' => 'Maria']);
        $b = $this->delivery(4, ['status' => 'in_production']);
        $this->delivery(1, ['fulfilment' => 'pickup', 'address' => null, 'geocode_id' => null]);
        $this->delivery(1, ['status' => 'cancelled', 'cancelled_at' => now()]);
        $this->delivery(1, [], '2027-01-07');

        $route = $this->actingAs($this->courier())->getJson('/api/route')->assertOk();

        $route->assertJson(['date' => self::TODAY_DATE, 'from' => '12:00', 'to' => '15:00', 'started_at' => null, 'departure' => '11:53', 'last_eta' => '12:22']);
        $this->assertSame([$a->id, $b->id, $c->id], $route->json('stops.*.order_id'));
        // The first stop as the window opens, then the drive and 5 minutes at each stop (D-026).
        $this->assertSame(['12:00', '12:11', '12:22'], $route->json('stops.*.eta'));
        $route->assertJsonPath('stops.0', [
            'order_id' => $a->id, 'position' => 1, 'address' => 'Strada 2 nr. 1, Sibiu', 'zone' => 'Sibiu',
            'lat' => round(RoutePlanner::SHOP[0] + 2 / 111.195, 6), 'lng' => RoutePlanner::SHOP[1],
            'recipient' => 'Maria', 'phone' => '0722 000 000',
            'items' => [['name' => 'Tort 2', 'weight_g' => 2000, 'boxes' => null, 'pieces' => null]],
            'eta' => '12:00', 'state' => 'next', 'at' => null, 'problem' => null, 'photo_url' => null,
        ]);
        $this->assertSame($b->user->name, $route->json('stops.1.recipient'));
    }

    public function test_a_stop_whose_street_has_no_point_comes_last_without_a_time(): void
    {
        $lost = $this->delivery(null);
        $near = $this->delivery(2);

        $route = $this->actingAs($this->courier())->getJson('/api/route')->assertOk();

        $this->assertSame([$near->id, $lost->id], $route->json('stops.*.order_id'));
        $this->assertSame(['12:00', null], $route->json('stops.*.eta'));
        $this->assertNull($route->json('stops.1.lat'));
    }

    public function test_a_day_without_deliveries_has_no_stops_and_cannot_be_started(): void
    {
        $this->actingAs($this->courier());

        $this->getJson('/api/route')->assertOk()->assertJson(['date' => self::TODAY_DATE, 'from' => null, 'to' => null, 'departure' => null, 'last_eta' => null, 'stops' => []]);
        $this->postJson('/api/route/start')->assertConflict()->assertExactJson(['message' => 'no_stops']);
    }

    // --- starting ---

    public function test_starting_saves_the_stops_puts_the_orders_on_the_way_and_emails_each_customer_once(): void
    {
        $b = $this->delivery(4);
        $a = $this->delivery(2);
        $this->travelTo('2027-01-06 11:00:00');
        $courier = $this->courier();

        $route = $this->actingAs($courier)->postJson('/api/route/start')->assertOk();

        $route->assertJson(['started_at' => '11:00', 'departure' => '11:00']);
        // Counted from the real start: 11:06, then 11:17.
        $this->assertSame(['11:06', '11:17'], $route->json('stops.*.eta'));
        $this->assertSame([$a->id, $b->id], RouteStop::query()->orderBy('position')->pluck('order_id')->all());
        $this->assertSame($courier->id, RouteStop::query()->first()->route->courier_id);
        $this->assertSame(['on_the_way', 'on_the_way'], [$a->fresh()->status->value, $b->fresh()->status->value]);
        Mail::assertQueued(OrderEmail::class, 2);
        Mail::assertQueued(OrderEmail::class, fn (OrderEmail $mail) => $mail->kind === 'on_the_way' && $mail->order->is($a));

        $this->travel(10)->minutes();
        $this->postJson('/api/route/start')->assertOk()->assertJson(['started_at' => '11:00']);
        Mail::assertQueued(OrderEmail::class, 2);
        $this->assertSame(2, RouteStop::query()->count());
    }

    public function test_the_on_the_way_email_gives_a_30_minute_window_around_the_estimate(): void
    {
        $order = $this->delivery(2);
        $this->travelTo('2027-01-06 12:46:00');
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();

        // Estimated 12:52, so about 12:50: between 12:35 and 13:05.
        $mail = new OrderEmail($order->fresh(), 'on_the_way');
        $mail->assertHasSubject("Comanda nr. {$order->id} e pe drum");
        $mail->assertSeeInOrderInHtml(['Comanda e pe drum', 'Curierul a plecat de la cofetărie cu comanda ta.', 'Ajunge', 'azi, între 12:35 și 13:05',
            'Strada 2 nr. 1, Sibiu', 'Plătești la livrare. Ora e estimată', 'Vezi comanda'], false);
        $mail->assertDontSeeInHtml('O poți modifica sau anula', false);
        $mail->assertSeeInText('azi, între 12:35 și 13:05', false);
    }

    public function test_the_window_in_the_email_never_starts_before_the_delivery_hours(): void
    {
        $order = $this->delivery(2);
        $this->travelTo('2027-01-06 11:53:46');
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk()->assertJsonPath('stops.0.eta', '12:00');

        // Around 12:00 it would start at 11:45; deliveries start at 12:00 (D-011).
        (new OrderEmail($order->fresh(), 'on_the_way'))->assertSeeInHtml('azi, între 12:00 și 12:30', false);
    }

    public function test_the_on_the_way_email_gives_the_delivery_hours_when_the_street_has_no_point(): void
    {
        $order = $this->delivery(null);
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();

        $mail = new OrderEmail($order->fresh(), 'on_the_way');
        $mail->assertSeeInHtml('azi, între 12:00 și 15:00', false);
        $mail->assertSeeInText('azi, între 12:00 și 15:00', false);
    }

    public function test_the_on_the_way_email_names_the_recipient_of_a_gift(): void
    {
        $gift = $this->delivery(2, ['recipient_name' => 'Maria']);
        $own = $this->delivery(4);
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();

        $mail = new OrderEmail($gift->fresh(), 'on_the_way');
        $mail->assertSeeInHtml('Ora e estimată: te rugăm să te asiguri că Maria e la adresă sau răspunde la telefon.', false);
        $mail->assertDontSeeInHtml('să fii la adresă', false);
        (new OrderEmail($own->fresh(), 'on_the_way'))->assertSeeInHtml('Ora e estimată: te rugăm să fii la adresă sau să răspunzi la telefon.', false);
    }

    // --- marking a stop ---

    public function test_delivered_needs_a_photo_marks_the_order_delivered_and_cannot_be_undone(): void
    {
        $order = $this->delivery(2);
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();
        $this->travelTo('2027-01-06 12:04:00');

        $this->post("/api/route/orders/{$order->id}/delivered", [], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonPath('errors.photo', ['required']);
        $this->post("/api/route/orders/{$order->id}/delivered", ['photo' => UploadedFile::fake()->create('a.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonPath('errors.photo', ['photo_type']);
        $route = $this->post("/api/route/orders/{$order->id}/delivered", ['photo' => $this->photo()], ['Accept' => 'application/json'])->assertOk();

        $route->assertJsonPath('stops.0.state', 'delivered')->assertJsonPath('stops.0.at', '12:04');
        $this->assertSame("/api/route/orders/{$order->id}/photo", $route->json('stops.0.photo_url'));
        $this->assertSame('delivered', $order->fresh()->status->value);
        Storage::disk('local')->assertExists($order->routeStop->photo_path);
        $this->get("/api/route/orders/{$order->id}/photo")->assertOk()->assertHeader('Cache-Control', 'no-store, private');

        $this->post("/api/route/orders/{$order->id}/delivered", ['photo' => $this->photo()], ['Accept' => 'application/json'])
            ->assertConflict()->assertExactJson(['message' => 'done']);
        $this->postJson("/api/route/orders/{$order->id}/problem", ['problem' => 'no_answer'])->assertConflict();
        Mail::assertQueued(OrderEmail::class, 1);
    }

    public function test_a_problem_marks_the_order_unfulfilled_and_emails_the_customer_without_the_note(): void
    {
        $quiet = $this->delivery(2);
        $other = $this->delivery(4);
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();

        $this->postJson("/api/route/orders/{$quiet->id}/problem", [])->assertUnprocessable()->assertJsonPath('errors.problem', ['required']);
        $this->postJson("/api/route/orders/{$quiet->id}/problem", ['problem' => 'lost'])->assertUnprocessable()->assertJsonPath('errors.problem', ['invalid']);
        $this->postJson("/api/route/orders/{$quiet->id}/problem", ['problem' => 'other', 'note' => str_repeat('a', 501)])->assertUnprocessable()->assertJsonPath('errors.note', ['invalid']);
        $this->postJson("/api/route/orders/{$quiet->id}/problem", ['problem' => 'no_answer'])->assertOk()
            ->assertJsonPath('stops.0.state', 'problem')->assertJsonPath('stops.0.problem', 'nu răspunde');
        $this->postJson("/api/route/orders/{$other->id}/problem", ['problem' => 'other', 'note' => 'Poarta închisă, câine în curte'])->assertOk()
            ->assertJsonPath('stops.1.problem', 'Poarta închisă, câine în curte');

        $this->assertSame(['unfulfilled', 'unfulfilled'], [$quiet->fresh()->status->value, $other->fresh()->status->value]);
        Mail::assertQueued(OrderEmail::class, fn (OrderEmail $mail) => $mail->kind === 'unfulfilled' && $mail->order->is($other));
        $mail = new OrderEmail($other->fresh(), 'unfulfilled');
        $mail->assertHasSubject("Comanda nr. {$other->id} nu a putut fi livrată");
        $mail->assertSeeInOrderInHtml(['Nu am putut livra comanda', 'O poți ridica de la cofetărie după ce se întoarce curierul, până la închidere.', 'Ridicare',
            'azi, miercuri, 6 ianuarie, până la 18:00', 'Cofetăria Doi Frați, Strada Octav Doicescu nr. 2, Cisnădie', 'Dacă nu o ridici azi, comanda se încheie.'], false);
        $mail->assertDontSeeInHtml('câine', false);
        $mail->assertDontSeeInText('câine', false);
    }

    public function test_marking_a_stop_loads_the_whole_route_only_once(): void
    {
        $order = $this->delivery(2);
        $this->delivery(4);
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();

        DB::enableQueryLog();
        $this->postJson("/api/route/orders/{$order->id}/problem", ['problem' => 'no_answer'])->assertOk();

        // The products are read with the whole route: once, for the answer.
        $this->assertCount(1, array_filter(DB::getQueryLog(), fn (array $query) => str_contains($query['query'], 'from "order_items"')));
    }

    public function test_on_a_sunday_the_unfulfilled_email_says_until_14(): void
    {
        $this->travelTo('2027-01-10 09:00:00');
        $order = $this->delivery(2, [], '2027-01-10');
        $this->actingAs($this->courier())->postJson('/api/route/start')->assertOk();
        $this->postJson("/api/route/orders/{$order->id}/problem", ['problem' => 'no_answer'])->assertOk();

        (new OrderEmail($order->fresh(), 'unfulfilled'))->assertSeeInHtml('azi, duminică, 10 ianuarie, până la 14:00', false);
    }

    public function test_only_stops_of_todays_started_route_can_be_marked(): void
    {
        $today = $this->delivery(2);
        $tomorrow = $this->delivery(2, [], '2027-01-07');
        $this->actingAs($this->courier());

        $this->postJson("/api/route/orders/{$today->id}/problem", ['problem' => 'no_answer'])->assertNotFound();
        $this->postJson('/api/route/start')->assertOk();
        $this->postJson("/api/route/orders/{$tomorrow->id}/problem", ['problem' => 'no_answer'])->assertNotFound();
        $this->get("/api/route/orders/{$today->id}/photo")->assertNotFound();
        $this->assertSame('confirmed', $tomorrow->fresh()->status->value);
    }

    /** @return array<string, array{string, string}> */
    public static function courierRoutes(): array
    {
        return ['the route' => ['get', '/api/route'], 'start' => ['post', '/api/route/start'], 'delivered' => ['post', '/api/route/orders/1/delivered'],
            'problem' => ['post', '/api/route/orders/1/problem'], 'photo' => ['get', '/api/route/orders/1/photo']];
    }

    #[DataProvider('courierRoutes')]
    public function test_guests_and_other_roles_are_refused(string $method, string $path): void
    {
        $this->json($method, $path)->assertUnauthorized();
        foreach ([Role::Customer, Role::Confectioner, Role::Owner] as $role) {
            $user = User::factory()->create();
            $user->forceFill(['role' => $role])->save();
            $this->actingAs($user->fresh())->json($method, $path)->assertForbidden();
        }
    }
}
