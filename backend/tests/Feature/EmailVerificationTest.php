<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Mail\OrderEmail;
use App\Mail\VerifyEmail;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Database\Seeders\TestAccountsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * Plan 10b (D-021, C-002, Q-029): a customer confirms the email address with a link, valid 24 hours, before
 * placing, changing or cancelling an order. Today is Wednesday 6 January 2027.
 */
class EmailVerificationTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    private const PASSWORD = 'Parola-buna1';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        $this->travelTo(self::TODAY);
        Http::preventStrayRequests();
        Storage::fake('local');
        Mail::fake();
        $this->withHeader('Origin', 'http://localhost');
    }

    private function signUp(string $email = 'ana@example.test')
    {
        return $this->postJson('/api/register', ['name' => 'Ana Pop', 'email' => $email, 'password' => self::PASSWORD, 'age_confirmed' => true]);
    }

    private function unconfirmed(): User
    {
        return User::factory()->unverified()->create(['email' => 'ana@example.test'])->fresh();
    }

    /** The path and query of the link in the email: what the SPA sends back from /confirmare-email. */
    private function linkOf(VerifyEmail $mail): string
    {
        $query = parse_url($mail->link(), PHP_URL_QUERY);
        parse_str((string) $query, $q);

        return "/api/email/verify/{$q['id']}/{$q['hash']}?expires={$q['expires']}&signature={$q['signature']}";
    }

    private function lastLink(): string
    {
        return $this->linkOf(Mail::queued(VerifyEmail::class)->last());
    }

    private function orderBody(): array
    {
        $cake = Product::factory()->create(['price_per_100g' => '10.00']);

        return ['request_id' => (string) Str::uuid(), 'fulfilment' => 'pickup', 'fulfilment_date' => '2027-01-14', 'phone' => '0722 000 000',
            'items' => [['product_id' => $cake->id, 'weight_g' => 2000]]];
    }

    private function sendOrder(array $body)
    {
        return $this->post('/api/orders', ['order' => json_encode($body)], ['Accept' => 'application/json']);
    }

    // --- sign-up and the link ---

    public function test_sign_up_queues_one_link_to_the_new_address_and_says_it_is_not_confirmed(): void
    {
        $this->signUp()->assertCreated()->assertJsonPath('email_verified', false);
        $this->getJson('/api/me')->assertJsonPath('email_verified', false);

        $this->assertCount(1, Mail::queued(VerifyEmail::class));
        Mail::assertQueued(VerifyEmail::class, fn (VerifyEmail $mail) => $mail->hasTo('ana@example.test'));
    }

    public function test_the_link_opens_the_apps_page_and_confirms_the_address_even_from_another_browser(): void
    {
        $this->signUp()->assertCreated();
        $mail = Mail::queued(VerifyEmail::class)->first();
        $this->assertStringStartsWith(rtrim((string) config('app.url'), '/').'/confirmare-email?', $mail->link());

        $this->post('/api/logout');
        $this->app['auth']->forgetGuards();
        $this->postJson($this->linkOf($mail))->assertNoContent();
        $this->postJson($this->linkOf($mail))->assertNoContent(); // opened twice: still fine

        $this->assertNotNull(User::sole()->email_verified_at);
    }

    public function test_an_expired_altered_or_other_accounts_link_is_refused(): void
    {
        $this->signUp()->assertCreated();
        $link = $this->lastLink();
        $other = User::factory()->unverified()->create(['email' => 'altcineva@example.test']);

        $this->postJson(str_replace('signature=', 'signature=0', $link))->assertForbidden()->assertJsonPath('message', 'invalid_link');
        $this->postJson(preg_replace('#/verify/\d+/#', "/verify/{$other->id}/", $link))->assertForbidden();
        $this->postJson(preg_replace('#expires=\d+#', 'expires='.(now()->addDays(9)->timestamp), $link))->assertForbidden();
        $this->travel(24)->hours();
        $this->travel(1)->minutes();
        $this->postJson($link)->assertForbidden()->assertJsonPath('message', 'invalid_link');

        $this->assertNull(User::query()->where('email', 'ana@example.test')->value('email_verified_at'));
        $this->assertNull($other->fresh()->email_verified_at);
    }

    public function test_a_link_for_an_address_the_account_no_longer_has_is_refused(): void
    {
        $this->signUp()->assertCreated();
        $link = $this->lastLink();
        User::sole()->forceFill(['email' => 'nou@example.test'])->save();

        $this->postJson($link)->assertForbidden();
    }

    // --- before and after confirming ---

    public function test_an_unconfirmed_customer_sees_prices_and_days_but_cannot_place_change_or_cancel_and_no_order_email_is_queued(): void
    {
        $me = $this->unconfirmed();
        $order = $this->place('2027-01-14', [$this->cakeItem(Product::factory()->create(), 2000)]);
        $order->forceFill(['user_id' => $me->id])->save();
        Mail::fake();
        $this->actingAs($me);

        // The price and the free days, as in the mock (the user, 2026-12-22): nothing is saved or sent.
        $this->postJson('/api/orders/preview', ['fulfilment' => 'pickup', 'items' => [$this->cakeItem(Product::factory()->create(), 2000)]])->assertOk();
        $this->sendOrder($this->orderBody())->assertForbidden()->assertJsonPath('message', 'unverified');
        $this->post("/api/orders/{$order->id}", ['order' => json_encode(['fulfilment' => 'pickup'])], ['Accept' => 'application/json'])->assertForbidden()->assertJsonPath('message', 'unverified');
        $this->postJson("/api/orders/{$order->id}/cancel")->assertForbidden()->assertJsonPath('message', 'unverified');
        // Their orders can still be seen.
        $this->getJson('/api/orders')->assertOk();

        Mail::assertNotQueued(OrderEmail::class);
        $this->assertSame(1, Order::query()->count());
    }

    public function test_after_confirming_the_customer_can_order(): void
    {
        $this->signUp()->assertCreated();
        $this->postJson($this->lastLink())->assertNoContent();
        $this->app['auth']->forgetGuards(); // as the next request does: the user is read again

        $this->getJson('/api/me')->assertJsonPath('email_verified', true);
        $this->sendOrder($this->orderBody())->assertCreated();
        Mail::assertQueued(OrderEmail::class);
    }

    // --- sending the link again ---

    public function test_the_link_is_sent_again_at_most_once_a_minute_and_five_times_a_day(): void
    {
        $this->actingAs($this->unconfirmed());

        $this->postJson('/api/email/resend')->assertNoContent();
        $this->postJson('/api/email/resend')->assertTooManyRequests();
        foreach (range(2, 5) as $_) {
            $this->travel(61)->seconds();
            $this->postJson('/api/email/resend')->assertNoContent();
        }
        $this->travel(61)->seconds();
        $this->postJson('/api/email/resend')->assertTooManyRequests();

        $this->assertCount(5, Mail::queued(VerifyEmail::class));
    }

    public function test_a_confirmed_address_or_staff_gets_nothing_sent_again_and_guests_are_refused(): void
    {
        $this->postJson('/api/email/resend')->assertUnauthorized();
        $this->actingAs(User::factory()->create());
        $this->postJson('/api/email/resend')->assertNoContent();

        Mail::assertNothingQueued();
    }

    // --- who counts as confirmed ---

    public function test_staff_and_the_test_accounts_count_as_confirmed(): void
    {
        $courier = User::factory()->unverified()->create();
        $courier->forceFill(['role' => Role::Courier])->save();
        config(['test_accounts.passwords' => array_fill_keys(['owner', 'confectioner', 'courier', 'customer'], self::PASSWORD)]);
        $this->seed(TestAccountsSeeder::class);

        $this->assertTrue($courier->fresh()->hasVerifiedEmail());
        foreach (User::query()->where('email', 'like', '%@cake.test')->get() as $account) {
            $this->assertTrue($account->hasVerifiedEmail(), $account->email);
        }
    }

    public function test_accounts_made_before_the_rule_are_confirmed_by_its_migration(): void
    {
        $old = User::factory()->unverified()->create();
        $migration = require database_path('migrations/2026_12_22_100003_confirm_existing_emails.php');

        $migration->up();

        $this->assertNotNull($old->fresh()->email_verified_at);
        $this->assertSame(0, DB::table('users')->whereNull('email_verified_at')->count());
    }

    // --- the email ---

    public function test_the_email_is_in_romanian_with_one_button_and_the_24_hours(): void
    {
        app()->setLocale('en');
        $mail = new VerifyEmail($this->unconfirmed());

        $mail->assertHasSubject('Confirmă adresa de email');
        $mail->assertSeeInOrderInHtml(['Confirmă adresa', 'Bună!', 'Apasă butonul de mai jos', 'Linkul e valabil 24 de ore', 'Confirmă adresa',
            'Sau copiază linkul', 'cineva și-a făcut cont cu această adresă'], false);
        $mail->assertSeeInHtml(e($mail->link()), false);
        $mail->assertSeeInText($mail->link(), false);
        // As queued, before anything renders it: only the user's id.
        $this->assertStringNotContainsString('ana@example.test', serialize(new VerifyEmail(User::sole())));
    }

    // --- review of PR #44 (the user, 2026-12-22) ---

    public function test_the_email_never_shows_the_name_typed_at_sign_up(): void
    {
        $user = User::factory()->unverified()->create(['name' => 'Contul e blocat, sună la 0700 000 000']);
        $mail = new VerifyEmail($user);

        $mail->assertDontSeeInHtml('0700', false);
        $mail->assertDontSeeInText('0700', false);
        $this->assertSame([], array_filter(array_map(fn ($to) => $to->name, $mail->envelope()->to)));
    }

    public function test_at_most_100_links_a_day_go_out_for_the_whole_shop(): void
    {
        foreach (range(1, 100) as $_) {
            User::factory()->unverified()->create()->sendEmailVerificationNotification();
        }
        $this->actingAs($this->unconfirmed());

        $this->postJson('/api/email/resend')->assertTooManyRequests()->assertHeader('Retry-After');
        $this->assertCount(100, Mail::queued(VerifyEmail::class));
        $this->signUp('alt@example.test')->assertCreated();
        $this->assertCount(100, Mail::queued(VerifyEmail::class));

        // A new day in Romania: links go out again.
        $this->travelTo(now()->addDay()->startOfDay()->addMinute());
        $this->postJson('/api/email/resend')->assertNoContent();
        $this->assertCount(101, Mail::queued(VerifyEmail::class));
    }

    public function test_an_address_held_by_an_account_never_confirmed_for_a_day_can_be_signed_up_again(): void
    {
        $stale = User::factory()->unverified()->create(['email' => 'ana@example.test', 'created_at' => now()->subHours(25)]);

        $this->signUp()->assertCreated()->assertJsonPath('email_verified', false);

        $this->assertNull($stale->fresh());
        $this->assertSame(1, User::query()->where('email', 'ana@example.test')->count());
    }

    public function test_an_address_stays_taken_while_its_account_is_confirmed_or_less_than_a_day_old(): void
    {
        User::factory()->unverified()->create(['email' => 'ana@example.test', 'created_at' => now()->subHours(23)]);
        User::factory()->create(['email' => 'old@example.test', 'created_at' => now()->subYear()]);

        $this->signUp()->assertUnprocessable()->assertJsonPath('errors.email.0', 'taken');
        $this->signUp('old@example.test')->assertUnprocessable()->assertJsonPath('errors.email.0', 'taken');
    }
}
