<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * One test account per role (<role>@cake.test), for the demo and SUBMISSION.md.
 * Passwords come from TEST_PASSWORD_<ROLE>; nothing is hard-coded. Safe to re-run.
 */
class TestAccountsSeeder extends Seeder
{
    public function run(): void
    {
        foreach (Role::cases() as $role) {
            $password = config("test_accounts.passwords.{$role->value}");

            if (blank($password)) {
                throw new RuntimeException('Set TEST_PASSWORD_'.strtoupper($role->value).' before seeding test accounts.');
            }

            $user = User::updateOrCreate(
                ['email' => "{$role->value}@cake.test"],
                ['name' => 'Test '.ucfirst($role->value), 'password' => $password],
            );
            // The demo accounts can order at once (D-021).
            $user->forceFill(['role' => $role, 'email_verified_at' => $user->email_verified_at ?? now()])->save();
        }
    }
}
