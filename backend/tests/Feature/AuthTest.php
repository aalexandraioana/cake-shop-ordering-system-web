<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-battery';

    protected function setUp(): void
    {
        parent::setUp();

        // Requests from the SPA's origin get Sanctum's session (stateful) handling.
        $this->withHeader('Origin', 'http://localhost');
    }

    private function makeUser(string $role = 'customer'): User
    {
        $user = User::factory()->create([
            'email' => 'ana@cake.test',
            'password' => self::PASSWORD,
        ]);
        $user->forceFill(['role' => $role])->save();

        return $user->fresh();
    }

    private function login(string $email = 'ana@cake.test', string $password = self::PASSWORD)
    {
        return $this->postJson('/api/login', ['email' => $email, 'password' => $password]);
    }

    public function test_correct_credentials_log_the_user_in_and_return_them(): void
    {
        $user = $this->makeUser('owner');

        $this->login()
            ->assertOk()
            ->assertExactJson([
                'id' => $user->id,
                'name' => $user->name,
                'email' => 'ana@cake.test',
                'role' => 'owner',
                'email_verified' => true,
            ]);

        $this->assertAuthenticatedAs($user);
    }

    public function test_wrong_password_is_rejected_with_a_generic_message(): void
    {
        $this->makeUser();

        $this->login(password: 'wrong-password')
            ->assertStatus(422)
            ->assertJsonPath('message', __('auth.failed'));

        $this->assertGuest();
    }

    public function test_unknown_email_gets_the_same_message_as_a_wrong_password(): void
    {
        $this->makeUser();

        $this->login(email: 'nobody@cake.test')
            ->assertStatus(422)
            ->assertJsonPath('message', __('auth.failed'));

        $this->assertGuest();
    }

    public function test_login_from_outside_the_app_is_refused_before_checking_the_password(): void
    {
        $this->makeUser();

        // No Origin/Referer from the SPA: Sanctum gives no session, so no login.
        $this->withoutHeader('Origin')
            ->login()
            ->assertForbidden();

        $this->assertGuest();
    }

    public function test_missing_or_invalid_fields_return_field_errors(): void
    {
        $this->postJson('/api/login', ['email' => 'not-an-email'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_me_requires_login(): void
    {
        $this->getJson('/api/me')->assertUnauthorized();
    }

    public function test_me_returns_the_logged_in_user_with_their_role(): void
    {
        $user = $this->makeUser('courier');
        $this->login()->assertOk();

        $this->getJson('/api/me')
            ->assertOk()
            ->assertJsonPath('id', $user->id)
            ->assertJsonPath('role', 'courier');
    }

    public function test_logout_ends_the_session(): void
    {
        $this->makeUser();
        $this->login()->assertOk();

        $this->postJson('/api/logout')->assertNoContent();

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/me')->assertUnauthorized();
    }

    public function test_the_sixth_login_attempt_in_a_minute_is_throttled(): void
    {
        $this->makeUser();

        for ($i = 1; $i <= 5; $i++) {
            $this->login(password: 'wrong-password')->assertStatus(422);
        }

        $this->login(password: 'wrong-password')->assertStatus(429);
    }

    public function test_session_cookie_is_http_only_and_same_site_lax(): void
    {
        $this->makeUser();

        $setCookies = $this->login()->headers->all('set-cookie');
        $session = collect($setCookies)
            ->first(fn (string $c) => str_starts_with($c, config('session.cookie').'='));

        $this->assertNotNull($session, 'no session cookie was set');
        $this->assertStringContainsStringIgnoringCase('httponly', $session);
        $this->assertStringContainsStringIgnoringCase('samesite=lax', $session);
    }

    public function test_login_accepts_the_email_in_any_case_and_with_spaces(): void
    {
        $user = $this->makeUser();

        $this->login(email: '  Ana@Cake.TEST ')->assertOk()->assertJsonPath('id', $user->id);

        $this->assertAuthenticatedAs($user);
    }
}
