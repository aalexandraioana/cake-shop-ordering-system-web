<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** One courier route a day (D-019); an order is on at most one stop. */
class RouteConstraintTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    private function route(string $date): int
    {
        return DB::table('routes')->insertGetId(['date' => $date, 'courier_id' => User::factory()->create()->id]);
    }

    private function delivery(): int
    {
        return $this->insertOrder(['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Cisnădie']);
    }

    public function test_a_second_route_on_the_same_date_is_refused(): void
    {
        $this->route('2026-12-15');

        $this->assertRejected(fn () => $this->route('2026-12-15'), self::UNIQUE_VIOLATION, 'two routes on one day');
    }

    public function test_an_order_is_on_one_stop_and_a_position_is_used_once_per_route(): void
    {
        $route = $this->route('2026-12-15');
        $order = $this->delivery();
        DB::table('route_stops')->insert(['route_id' => $route, 'order_id' => $order, 'position' => 1]);

        $this->assertRejected(fn () => DB::table('route_stops')->insert(['route_id' => $route, 'order_id' => $order, 'position' => 2]),
            self::UNIQUE_VIOLATION, 'the same order on two stops');
        $this->assertRejected(fn () => DB::table('route_stops')->insert(['route_id' => $route, 'order_id' => $this->delivery(), 'position' => 1]),
            self::UNIQUE_VIOLATION, 'two stops at position 1');
        $this->assertRejected(fn () => DB::table('route_stops')->insert(['route_id' => $route, 'order_id' => $this->delivery(), 'position' => 0]),
            self::CHECK_VIOLATION, 'position 0');
    }
}
