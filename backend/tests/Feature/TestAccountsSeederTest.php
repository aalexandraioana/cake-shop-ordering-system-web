<?php

namespace Tests\Feature;

use App\Models\User;
use Database\Seeders\TestAccountsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class TestAccountsSeederTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORDS = [
        'owner' => 'pw-owner-1',
        'confectioner' => 'pw-confectioner-1',
        'courier' => 'pw-courier-1',
        'customer' => 'pw-customer-1',
    ];

    public function test_it_creates_one_account_per_role_with_the_configured_passwords(): void
    {
        config(['test_accounts.passwords' => self::PASSWORDS]);

        $this->seed(TestAccountsSeeder::class);

        foreach (self::PASSWORDS as $role => $password) {
            $user = User::where('email', "$role@cake.test")->firstOrFail();
            $this->assertSame($role, $user->role->value);
            $this->assertTrue(Hash::check($password, $user->password));
        }
        $this->assertSame(4, User::count());
    }

    public function test_it_refuses_to_run_when_a_password_is_missing(): void
    {
        config(['test_accounts.passwords' => array_merge(self::PASSWORDS, ['courier' => null])]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('TEST_PASSWORD_COURIER');

        $this->seed(TestAccountsSeeder::class);
    }
}
