<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class UserRoleConstraintTest extends TestCase
{
    use RefreshDatabase;

    private function row(string $role): array
    {
        return [
            'name' => 'X',
            'email' => $role.'@cake.test',
            'password' => 'hash',
            'role' => $role,
        ];
    }

    public function test_the_database_rejects_a_role_outside_the_four(): void
    {
        try {
            DB::table('users')->insert($this->row('admin'));
            $this->fail('the database accepted the role "admin"');
        } catch (QueryException $e) {
            $this->assertSame('23514', $e->getCode(), 'expected a CHECK constraint violation');
        }
    }

    public function test_the_database_accepts_each_of_the_four_roles(): void
    {
        foreach (['customer', 'confectioner', 'courier', 'owner'] as $role) {
            DB::table('users')->insert($this->row($role));
        }

        $this->assertSame(4, DB::table('users')->count());
    }

    public function test_a_new_user_is_a_customer_by_default(): void
    {
        $user = User::factory()->create()->fresh();

        $this->assertSame(Role::Customer, $user->role);
    }
}
