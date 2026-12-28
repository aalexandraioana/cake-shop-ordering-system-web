<?php

namespace Tests\Feature;

use App\Mail\OrderEmail;
use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use App\Services\CancelOrder;
use App\Services\PlaceOrder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * The customer's emails (plan 10, D-013, D-023, D-030): an order confirmed, changed or cancelled, queued once
 * the order is saved, in Romanian only. Today is Wednesday 6 January 2027.
 */
class OrderEmailsTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const DAY = '2027-01-14'; // Thursday, made on Wednesday: can be changed through Tuesday the 12th

    private User $me;

    private Product $cake;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Http::preventStrayRequests();
        Storage::fake('local');
        Mail::fake();
        $this->me = User::factory()->create(['name' => 'Ana Pop', 'email' => 'ana@example.test'])->fresh();
        $this->cake = Product::factory()->create(['name' => 'Tort de probă', 'price_per_100g' => '10.00']);
    }

    private function piece(): Product
    {
        return Product::factory()->create([
            'category_id' => Category::query()->where('key', 'bucata')->value('id'),
            'name' => 'Cannoli cu fistic', 'price_per_100g' => null, 'price_per_piece' => '6.90',
        ]);
    }

    private function sendOrder(array $over = [], ?array $items = null)
    {
        return $this->actingAs($this->me)->post('/api/orders', ['order' => json_encode(array_merge([
            'request_id' => (string) Str::uuid(), 'fulfilment' => 'pickup', 'fulfilment_date' => self::DAY, 'phone' => '0722 000 000',
            'items' => $items ?? [$this->cakeItem($this->cake, 2000)],
        ], $over))], ['Accept' => 'application/json']);
    }

    /** A pickup placed through the service, as the API does, for this customer. */
    private function placed(array $items, array $over = []): Order
    {
        return app(PlaceOrder::class)->place($this->me, $this->orderInput(self::DAY, $over + ['phone' => '0722 000 000']), $items);
    }

    private function body(Order $order, array $over = []): array
    {
        return array_merge([
            'fulfilment' => $order->fulfilment->value, 'fulfilment_date' => $order->fulfilment_date->toDateString(),
            'address' => $order->address, 'phone' => $order->phone, 'recipient_name' => $order->recipient_name,
            'items' => $order->items->sortBy('id')->values()->map(fn (OrderItem $i) => $i->only(['id', 'product_id', 'weight_g', 'boxes', 'pieces', 'message', 'figurines', 'notes']) + ['photo' => null])->all(),
        ], $over);
    }

    private function change(Order $order, array $body)
    {
        return $this->actingAs($this->me)->post("/api/orders/{$order->id}", ['order' => json_encode($body)], ['Accept' => 'application/json']);
    }

    /** @return list<OrderEmail> */
    private function queued(): array
    {
        return Mail::queued(OrderEmail::class)->all();
    }

    // --- when an email is queued ---

    public function test_a_placed_order_queues_one_confirmation_to_its_customer_and_the_same_request_again_none(): void
    {
        $request = (string) Str::uuid();
        $id = $this->sendOrder(['request_id' => $request])->assertCreated()->json('id');
        $this->sendOrder(['request_id' => $request])->assertOk(); // the same order, answered again (C-007)

        $this->assertCount(1, $this->queued());
        Mail::assertQueued(OrderEmail::class, fn (OrderEmail $mail) => $mail->hasTo('ana@example.test') && $mail->kind === 'confirmed' && $mail->order->id === $id);
    }

    public function test_a_refused_order_queues_nothing_before_or_inside_the_transaction(): void
    {
        $this->sendOrder(['fulfilment_date' => '2027-01-06'])->assertStatus(422); // too soon, refused before
        $this->sendOrder(['fulfilment_date' => '2027-03-20'])->assertStatus(422); // past the 60 days, refused while the day is held

        Mail::assertNothingQueued();
        $this->assertSame(0, Order::query()->count());
    }

    public function test_a_saved_change_queues_one_email_and_the_same_change_again_none(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000)]);
        $body = $this->body($order, ['phone' => '0733 111 222']);

        $this->change($order, $body)->assertOk();
        $this->change($order, $body)->assertOk();

        $changed = array_values(array_filter($this->queued(), fn (OrderEmail $mail) => $mail->kind === 'changed'));
        $this->assertCount(1, $changed);
        $this->assertTrue($changed[0]->hasTo('ana@example.test'));
    }

    public function test_a_change_that_is_refused_or_too_late_queues_nothing(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000)]);
        Mail::fake();

        $this->change($order, $this->body($order, ['fulfilment_date' => '2027-03-20']))->assertStatus(422);
        $this->travelTo('2027-01-13 00:00:01');
        $this->change($order, $this->body($order, ['phone' => '0733 111 222']))->assertStatus(409);

        Mail::assertNothingQueued();
    }

    public function test_a_cancelled_order_queues_one_email_and_cancelling_again_or_too_late_none(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000)]);
        $late = $this->placed([$this->cakeItem($this->cake, 1500)]);
        Mail::fake();

        $this->actingAs($this->me)->postJson("/api/orders/{$order->id}/cancel")->assertOk();
        $this->actingAs($this->me)->postJson("/api/orders/{$order->id}/cancel")->assertOk();
        $this->travelTo('2027-01-13 00:00:01');
        $this->actingAs($this->me)->postJson("/api/orders/{$late->id}/cancel")->assertStatus(409);

        $this->assertCount(1, $this->queued());
        Mail::assertQueued(OrderEmail::class, fn (OrderEmail $mail) => $mail->kind === 'cancelled' && $mail->order->id === $order->id && $mail->hasTo('ana@example.test'));
    }

    public function test_the_queued_email_carries_the_orders_number_not_its_data(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000, ['message' => 'La mulți ani, Ana!'])]);

        $job = serialize(new OrderEmail($order, 'confirmed'));

        $this->assertStringNotContainsString('0722 000 000', $job);
        $this->assertStringNotContainsString('La mulți ani', $job);
        $this->assertStringNotContainsString('ana@example.test', $job);
    }

    // --- what an email says ---

    public function test_the_confirmation_of_a_delivery_says_when_where_what_the_estimate_and_until_when(): void
    {
        $order = Order::factory()->create([
            'user_id' => $this->me->id, 'fulfilment' => 'delivery', 'address' => 'Strada de probă 10, Cisnădie',
            'fulfilment_date' => self::DAY, 'production_date' => '2027-01-13', 'phone' => '0722 000 000', 'estimate' => '322.50',
        ]);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $this->cake->id, 'weight_g' => 2000, 'price_per_100g' => '12.50',
            'extras' => '35.00', 'estimate' => '285.00', 'message' => 'La mulți ani!', 'figurines' => true]);

        $mail = new OrderEmail($order, 'confirmed');

        $mail->assertHasSubject("Comanda nr. {$order->id} e confirmată");
        $mail->assertSeeInOrderInHtml(['Comanda e confirmată', 'Bună, Ana Pop!', (string) $order->id, 'Livrare', 'joi, 14 ianuarie, 12:00 – 15:00',
            'Adresa', 'Strada de probă 10, Cisnădie', 'Telefon', '0722 000 000', 'Tort de probă, 2,0 kg', '285,00 lei',
            'mesaj: „La mulți ani!” · figurine sau design special', 'Total estimat', '≈ 322,50 lei',
            'Plătești la livrare. Prețul final se stabilește după greutatea reală a tortului și poate varia ușor.',
            'O poți modifica sau anula până marți, 12 ianuarie, inclusiv.', 'Vezi comenzile mele'], false);
        $mail->assertSeeInHtml(rtrim((string) config('app.url'), '/').'/comenzile-mele', false);
        $mail->assertSeeInOrderInText(['Comanda e confirmată', 'joi, 14 ianuarie, 12:00 – 15:00', 'Tort de probă, 2,0 kg', '≈ 322,50 lei', '/comenzile-mele'], false);
    }

    public function test_the_confirmation_of_a_pickup_says_the_shops_hours_and_address(): void
    {
        $box = Product::factory()->box()->create(['name' => 'Prăjituri de probă']);
        $order = $this->placed([$this->cakeItem($this->cake, 2000), $this->boxItem($box, 2)]);

        $mail = new OrderEmail($order, 'confirmed');

        $mail->assertSeeInOrderInHtml(['Ridicare', 'joi, 14 ianuarie, 10:00 – 18:00', 'De unde', 'Cofetăria Doi Frați, Strada Octav Doicescu nr. 2, Cisnădie',
            'Tort de probă, 2,0 kg', 'Prăjituri de probă, 2 cutii', 'Total estimat', '≈', 'Plătești la ridicare. Prețul final'], false);
        $mail->assertDontSeeInHtml('Adresa', false);
    }

    public function test_an_order_of_pieces_only_has_an_exact_total_without_the_weight_sentence(): void
    {
        $order = $this->placed([['product_id' => $this->piece()->id, 'pieces' => 6]]);

        $mail = new OrderEmail($order, 'confirmed');

        $mail->assertSeeInOrderInHtml(['Cannoli cu fistic, 6 bucăți', '41,40 lei', 'Total', '41,40 lei', 'Plătești la ridicare.'], false);
        $mail->assertDontSeeInHtml('≈', false);
        $mail->assertDontSeeInHtml('Total estimat', false);
        $mail->assertDontSeeInHtml('greutatea', false);
        $mail->assertDontSeeInText('≈', false);
    }

    public function test_a_mixed_order_stays_an_estimate_and_twenty_pieces_take_de(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000), ['product_id' => $this->piece()->id, 'pieces' => 20]]);

        $mail = new OrderEmail($order, 'confirmed');

        $mail->assertSeeInOrderInHtml(['Cannoli cu fistic, 20 de bucăți', 'Total estimat', '≈'], false);
    }

    public function test_the_changed_email_shows_the_order_as_it_is_now(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000)]);
        $this->change($order, $this->body($order, ['items' => [$this->body($order)['items'][0], $this->cakeItem($this->cake, 1500) + ['photo' => null]]]))->assertOk();

        $mail = new OrderEmail($order->fresh(), 'changed');

        $mail->assertHasSubject("Comanda nr. {$order->id} a fost modificată");
        $mail->assertSeeInOrderInHtml(['Comanda e modificată', 'Am salvat modificările', 'Tort de probă, 2,0 kg', 'Tort de probă, 1,5 kg', 'Vezi comenzile mele'], false);
    }

    public function test_the_cancelled_email_names_the_day_and_products_without_a_total_and_links_to_the_catalog(): void
    {
        $order = $this->placed([$this->cakeItem($this->cake, 2000)]);
        app(CancelOrder::class)->cancel($this->me, $order->id);

        $mail = new OrderEmail($order->fresh(), 'cancelled');

        $mail->assertHasSubject("Comanda nr. {$order->id} a fost anulată");
        $mail->assertSeeInOrderInHtml(['Comanda e anulată', 'Nu ai nimic de plătit', 'joi, 14 ianuarie', 'Tort de probă, 2,0 kg', 'Vezi catalogul'], false);
        $mail->assertSeeInHtml(rtrim((string) config('app.url'), '/').'/catalog', false);
        foreach (['Total', '0722 000 000', 'O poți modifica', 'Plătești'] as $gone) {
            $mail->assertDontSeeInHtml($gone, false);
        }
    }

    public function test_emails_are_in_romanian_even_when_the_app_speaks_english(): void
    {
        app()->setLocale('en');
        $order = $this->placed([$this->cakeItem($this->cake, 2000)]);

        $mail = new OrderEmail($order, 'confirmed');

        $mail->assertSeeInHtml('joi, 14 ianuarie', false);
        $mail->assertSeeInHtml('Comanda e confirmată', false);
        $this->assertSame('ro', $mail->locale);
    }

    public function test_the_plain_text_shows_what_was_typed_not_html_entities(): void
    {
        $this->me->forceFill(['name' => 'Ana & Ion'])->save();
        $order = $this->placed([$this->cakeItem($this->cake, 2000, ['message' => "Pentru Ion's \"zi\" <3"])]);

        $mail = new OrderEmail($order, 'confirmed');

        $mail->assertSeeInText('Bună, Ana & Ion!', false);
        $mail->assertSeeInText("mesaj: „Pentru Ion's \"zi\" <3”", false);
        $mail->assertDontSeeInText('&amp;', false);
        // The HTML version still escapes it.
        $mail->assertSeeInHtml('Ana &amp; Ion', false);
        $mail->assertDontSeeInHtml('<3', false);
    }

    public function test_a_failed_send_is_tried_again_over_twenty_minutes_and_a_gone_order_is_dropped(): void
    {
        $mail = new OrderEmail($this->placed([$this->cakeItem($this->cake, 2000)]), 'confirmed');

        $this->assertSame(4, $mail->tries);
        $this->assertSame([60, 300, 900], $mail->backoff);
        $this->assertTrue($mail->deleteWhenMissingModels);
        // Its products are read once, when it is sent; none travel with the job.
        $this->assertStringNotContainsString('items', serialize($mail));
    }

    public function test_a_hanging_mail_server_is_given_up_on_after_ten_seconds(): void
    {
        $this->assertSame(10, config('mail.mailers.smtp.timeout'));
    }

    public function test_the_sender_is_named_after_the_shop(): void
    {
        $this->assertSame('Cofetăria Doi Frați', config('mail.from.name'));
    }

    // --- when the owner's calendar changes (plan 17) ---

    /** My order for Thursday the 14th, moved to Wednesday the 13th, with its proposal. */
    private function proposed(string $reason, array $over = []): Order
    {
        $order = Order::factory()->create($over + [
            'user_id' => $this->me->id, 'status' => 'waiting_for_customer', 'fulfilment_date' => '2027-01-13', 'production_date' => '2027-01-12', 'estimate' => '200.00',
        ]);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $this->cake->id, 'weight_g' => 2000]);
        $order->proposals()->forceCreate(['original_date' => self::DAY, 'proposed_date' => '2027-01-13', 'reason' => $reason, 'status' => 'open']);

        return $order;
    }

    public function test_the_proposal_says_which_day_is_gone_which_is_proposed_and_until_when_to_answer(): void
    {
        $order = $this->proposed('no_delivery', ['fulfilment' => 'delivery', 'address' => 'Strada de probă 10, Cisnădie']);

        $mail = new OrderEmail($order, 'proposal');

        $mail->assertHasSubject("Comanda nr. {$order->id}: îți propunem altă zi");
        $mail->assertSeeInOrderInHtml(['Îți propunem altă zi', 'Bună, Ana Pop! Joi, 14 ianuarie nu mai putem livra comanda ta. Ne pare rău! Îți propunem ziua de mai jos.',
            'Ziua propusă', 'miercuri, 13 ianuarie, 12:00 – 15:00', 'Adresa', 'Strada de probă 10, Cisnădie', 'Tort de probă, 2,0 kg', '≈ 200,00 lei',
            'Poți accepta ziua, alege alta sau anula comanda. Plătești la livrare.',
            'Răspunde până luni, 11 ianuarie, inclusiv. Dacă nu primim un răspuns, comanda se anulează.', 'Răspunde la propunere'], false);
        // The deadline stands out from the notes around it.
        $this->assertMatchesRegularExpression('/<p style="[^"]*color:#2A3329;?">Răspunde până/', $mail->render());
        $mail->assertSeeInOrderInText(['Ziua propusă: miercuri, 13 ianuarie, 12:00 – 15:00', 'Răspunde până luni, 11 ianuarie, inclusiv.', '/comenzile-mele'], false);
    }

    public function test_a_day_the_shop_cannot_make_the_order_for_is_said_so(): void
    {
        foreach (['closed', 'capacity'] as $reason) {
            (new OrderEmail($this->proposed($reason), 'proposal'))
                ->assertSeeInOrderInHtml(['Pentru joi, 14 ianuarie nu mai putem pregăti comanda ta. Ne pare rău!', 'miercuri, 13 ianuarie, 10:00 – 18:00', 'Plătești la ridicare.'], false);
        }
    }

    public function test_an_order_cancelled_without_an_answer_says_why(): void
    {
        $order = $this->proposed('closed');

        $mail = new OrderEmail($order, 'no_answer');

        $mail->assertHasSubject("Comanda nr. {$order->id} a fost anulată");
        $mail->assertSeeInOrderInHtml(['Comanda e anulată', 'Nu am primit un răspuns la ziua propusă, așa că am anulat comanda. Nu ai nimic de plătit.',
            'Ziua propusă', 'miercuri, 13 ianuarie, 10:00 – 18:00', 'Dacă încă o dorești, poți face oricând o comandă nouă.', 'Vezi catalogul'], false);
        $mail->assertSeeInHtml(rtrim((string) config('app.url'), '/').'/catalog', false);
        $mail->assertDontSeeInHtml('Total estimat', false);
        $mail->assertDontSeeInHtml('cum ai cerut', false);
        $mail->assertDontSeeInText('Total estimat', false);
    }

    public function test_a_delivery_that_becomes_a_pickup_says_where_and_until_when(): void
    {
        $order = Order::factory()->create(['user_id' => $this->me->id, 'status' => 'in_production', 'fulfilment_date' => '2027-01-07', 'production_date' => '2027-01-06']);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $this->cake->id]);

        $mail = new OrderEmail($order, 'pickup_instead');

        $mail->assertHasSubject("Comanda nr. {$order->id} se ridică de la cofetărie");
        $mail->assertSeeInOrderInHtml(['Comanda se ridică de la cofetărie',
            'Joi, 7 ianuarie nu putem livra. Ne pare rău! Comanda ta e deja în lucru și te așteaptă la cofetărie în aceeași zi.',
            'Ridicare', 'joi, 7 ianuarie, 10:00 – 18:00', 'De unde', 'Cofetăria Doi Frați', 'Plătești la ridicare. Prețul final', 'Vezi comanda'], false);
        $mail->assertDontSeeInHtml('O poți modifica', false);
    }

    public function test_a_new_last_day_to_collect_says_which_day_is_closed(): void
    {
        CalendarDay::query()->create(['date' => '2027-01-07', 'is_closed' => true]);
        $order = Order::factory()->create(['user_id' => $this->me->id, 'status' => 'ready_for_pickup', 'fulfilment_date' => '2027-01-06', 'production_date' => '2027-01-05']);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $this->cake->id]);

        $mail = new OrderEmail($order, 'new_pickup_day', '2027-01-07');

        $mail->assertHasSubject("Comanda nr. {$order->id}: altă zi de ridicare");
        $mail->assertSeeInOrderInHtml(['Altă zi de ridicare', 'Joi, 7 ianuarie cofetăria e închisă. Dacă nu ajungi azi, comanda ta te așteaptă și vineri.',
            'Ridicare', 'azi, miercuri, 6 ianuarie, până la 18:00, sau vineri, 8 ianuarie, până la 18:00', 'Plătești la ridicare.', 'Vezi comanda'], false);
    }

    public function test_yesterdays_order_is_not_told_it_can_be_collected_on_a_day_that_is_closed(): void
    {
        CalendarDay::query()->create(['date' => '2027-01-06', 'is_closed' => true]);
        $order = Order::factory()->create(['user_id' => $this->me->id, 'status' => 'ready_for_pickup', 'fulfilment_date' => '2027-01-05', 'production_date' => '2027-01-04']);
        OrderItem::factory()->create(['order_id' => $order->id, 'product_id' => $this->cake->id]);

        $mail = new OrderEmail($order, 'new_pickup_day', '2027-01-06');

        $mail->assertSeeInOrderInHtml(['Miercuri, 6 ianuarie cofetăria e închisă. Comanda ta te așteaptă joi.', 'joi, 7 ianuarie, până la 18:00'], false);
        $mail->assertDontSeeInHtml('azi', false);
    }
}
