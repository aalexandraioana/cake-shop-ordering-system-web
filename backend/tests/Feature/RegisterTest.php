<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/** Sign-up (contract C-002, D-021, D-036). */
class RegisterTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'Tort-cu-visine9';

    protected function setUp(): void
    {
        parent::setUp();

        // Requests from the SPA's origin get Sanctum's session (stateful) handling.
        $this->withHeader('Origin', 'http://localhost');
    }

    private function register(array $overrides = [])
    {
        return $this->postJson('/api/register', array_merge([
            'name' => 'Ioana Pop',
            'email' => 'ioana@example.ro',
            'password' => self::PASSWORD,
            'age_confirmed' => true,
        ], $overrides));
    }

    public function test_sign_up_creates_a_customer_logs_them_in_and_hashes_the_password(): void
    {
        $response = $this->register()->assertCreated();

        $user = User::sole();
        $response->assertExactJson([
            'id' => $user->id,
            'name' => 'Ioana Pop',
            'email' => 'ioana@example.ro',
            'role' => 'customer',
            'email_verified' => false,
        ]);
        $this->assertSame(Role::Customer, $user->role);
        $this->assertNotSame(self::PASSWORD, $user->getRawOriginal('password'));
        $this->assertTrue(Hash::check(self::PASSWORD, $user->password));
        $this->assertAuthenticatedAs($user);
        $this->getJson('/api/me')->assertOk()->assertJsonPath('id', $user->id);
    }

    public function test_a_role_in_the_input_is_ignored(): void
    {
        $this->register(['role' => 'owner'])->assertCreated()->assertJsonPath('role', 'customer');

        $this->assertSame(Role::Customer, User::sole()->role);
    }

    public function test_the_email_is_trimmed_and_lowercased(): void
    {
        $this->register(['email' => '  Ioana@Example.RO '])->assertCreated();

        $this->assertSame('ioana@example.ro', User::sole()->email);
    }

    public function test_an_email_that_already_has_an_account_is_refused_whatever_its_case(): void
    {
        User::factory()->create(['email' => 'ioana@example.ro']);

        $this->register(['email' => 'IOANA@example.ro'])
            ->assertStatus(422)
            ->assertJsonPath('errors.email', ['taken']);

        $this->assertSame(1, User::count());
        $this->assertGuest();
    }

    public function test_without_the_age_confirmation_nothing_is_stored(): void
    {
        $this->register(['age_confirmed' => false])
            ->assertStatus(422)
            ->assertJsonPath('errors.age_confirmed', ['accepted']);

        $this->register(['age_confirmed' => null])
            ->assertStatus(422)
            ->assertJsonPath('errors.age_confirmed', ['accepted']);

        $this->assertSame(0, User::count());
        $this->assertGuest();
    }

    public function test_missing_and_invalid_fields_return_codes_not_sentences(): void
    {
        $this->postJson('/api/register', ['email' => 'not-an-email', 'name' => str_repeat('a', 256)])
            ->assertStatus(422)
            ->assertJsonPath('errors.name', ['max'])
            ->assertJsonPath('errors.email', ['email'])
            ->assertJsonPath('errors.password', ['required'])
            ->assertJsonPath('errors.age_confirmed', ['accepted']);

        $this->postJson('/api/register', [])
            ->assertStatus(422)
            ->assertJsonPath('errors.name', ['required'])
            ->assertJsonPath('errors.email', ['required']);
    }

    /** D-036: 8 to 72 characters, a lowercase and an uppercase letter, a digit and a symbol. */
    public function test_a_weak_password_is_refused_with_the_rules_it_breaks(): void
    {
        $cases = [
            'Ab1!' => ['min'],
            'tortcuvisine9!' => ['mixed'],
            'Tortcuvisine!' => ['numbers'],
            'Tortcuvisine9' => ['symbols'],
            'Aa1!'.str_repeat('x', 69) => ['max'],
        ];

        foreach ($cases as $password => $codes) {
            $this->register(['password' => $password])
                ->assertStatus(422)
                ->assertJsonPath('errors.password', $codes);
        }

        $this->assertSame(0, User::count());
    }

    public function test_the_longest_allowed_password_is_accepted(): void
    {
        $this->register(['password' => 'Aa1!'.str_repeat('x', 68)])->assertCreated();
    }

    public function test_sign_up_gives_a_new_session_id(): void
    {
        $this->get('/sanctum/csrf-cookie');
        $before = session()->getId();

        $this->register()->assertCreated();

        $this->assertNotSame($before, session()->getId());
    }

    public function test_sign_up_from_outside_the_app_is_refused(): void
    {
        $this->withoutHeader('Origin')->register()->assertForbidden();

        $this->assertSame(0, User::count());
    }

    public function test_the_sixth_sign_up_in_a_minute_from_one_address_is_throttled(): void
    {
        for ($i = 1; $i <= 5; $i++) {
            $this->register(['email' => "ioana{$i}@example.ro", 'age_confirmed' => false])->assertStatus(422);
        }

        $this->register(['email' => 'ioana6@example.ro'])->assertStatus(429);
        $this->assertSame(0, User::count());
    }
}
