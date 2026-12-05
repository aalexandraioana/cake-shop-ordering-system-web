<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RoleGuardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // A route that exists only in this test, so the app gets no fake endpoint.
        Route::middleware(['api', 'auth:sanctum', 'role:owner'])
            ->get('/api/_test/owner-only', fn () => ['ok' => true]);
    }

    private function userWithRole(string $role): User
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();

        return $user->fresh();
    }

    public function test_a_guest_is_unauthorized(): void
    {
        $this->getJson('/api/_test/owner-only')->assertUnauthorized();
    }

    public function test_a_customer_is_forbidden_on_an_owner_only_route(): void
    {
        $this->actingAs($this->userWithRole('customer'))
            ->getJson('/api/_test/owner-only')
            ->assertForbidden();
    }

    public function test_the_owner_is_allowed(): void
    {
        $this->actingAs($this->userWithRole('owner'))
            ->getJson('/api/_test/owner-only')
            ->assertOk()
            ->assertExactJson(['ok' => true]);
    }
}
