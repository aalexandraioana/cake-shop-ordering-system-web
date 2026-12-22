<?php

namespace Tests\Unit;

use App\Support\RoutePlanner;
use PHPUnit\Framework\TestCase;

/**
 * The courier's route (plan 15, T-02, W-04): from the shop (D-026), the nearest stop first and then 2-opt, over the
 * straight line × 1.3 at 25 km/h with 5 minutes at each stop (D-007, D-026); every stop reached within 2 hours (D-011).
 * Points are [lat, lng].
 */
class RoutePlannerTest extends TestCase
{
    /** A point $km kilometres north of the shop: 1° of latitude is 111.195 km on a 6371 km Earth. */
    private static function north(float $km): array
    {
        return [RoutePlanner::SHOP[0] + $km / 111.195, RoutePlanner::SHOP[1]];
    }

    public function test_a_stretch_takes_the_straight_line_times_1_3_at_25_km_an_hour(): void
    {
        // 10 km in a straight line: 13 km of road, 31.2 minutes.
        $this->assertEqualsWithDelta(31.2, RoutePlanner::minutes(RoutePlanner::SHOP, self::north(10)), 0.05);
        $this->assertSame(0.0, RoutePlanner::minutes(RoutePlanner::SHOP, RoutePlanner::SHOP));
    }

    public function test_an_empty_day_and_a_single_stop(): void
    {
        $this->assertSame([], RoutePlanner::order([]));
        $this->assertTrue(RoutePlanner::fits([]));
        $this->assertSame([7], RoutePlanner::order([7 => self::north(3)]));
        $this->assertEqualsWithDelta([7 => 9.36], RoutePlanner::arrivals([7 => self::north(3)]), 0.01);
    }

    public function test_stops_in_a_line_are_visited_nearest_first(): void
    {
        $stops = [1 => self::north(6), 2 => self::north(2), 3 => self::north(4)];

        $this->assertSame([2, 3, 1], RoutePlanner::order($stops));
    }

    public function test_each_stop_is_reached_after_the_drive_and_5_minutes_at_every_stop_before_it(): void
    {
        $arrivals = RoutePlanner::arrivals([2 => self::north(2), 3 => self::north(4), 1 => self::north(6)]);

        // 2 km of straight line is 6.24 minutes.
        $this->assertEqualsWithDelta([2 => 6.24, 3 => 6.24 + 5 + 6.24, 1 => 6.24 * 3 + 10], $arrivals, 0.01);
    }

    public function test_2_opt_untangles_the_route_nearest_first_would_cross(): void
    {
        // Nearest first goes 1 km east, then crosses back west past the shop to the west pair, and back east again.
        $east = fn (float $km, float $north = 0) => [RoutePlanner::SHOP[0] + $north / 111.195, RoutePlanner::SHOP[1] + $km / 77.8];
        $stops = ['a' => $east(1), 'b' => $east(-1.5), 'c' => $east(-1.5, 1), 'd' => $east(4), 'e' => $east(4, 1)];

        $order = RoutePlanner::order($stops);

        $this->assertSame(['b', 'c', 'a', 'd', 'e'], $order, 'west first, then east: no crossing');
        $this->assertLessThan(self::length(['a', 'b', 'c', 'd', 'e'], $stops), self::length($order, $stops));
    }

    public function test_a_route_fits_only_when_every_stop_is_reached_within_two_hours(): void
    {
        // 30 km of straight line: 93.6 minutes; ten stops there: 93.6 + 9 × 5 = 138.6.
        $this->assertTrue(RoutePlanner::fits([1 => self::north(30)]));
        $this->assertFalse(RoutePlanner::fits(array_fill(1, 10, self::north(30))));
        $this->assertTrue(RoutePlanner::fits(array_fill(1, 5, self::north(30))));
        // 40 km: 124.8 minutes even alone.
        $this->assertFalse(RoutePlanner::fits([1 => self::north(40)]));
    }

    /** @param list<int|string> $order */
    private static function length(array $order, array $stops): float
    {
        $at = RoutePlanner::SHOP;
        $total = 0.0;
        foreach ($order as $key) {
            $total += RoutePlanner::minutes($at, $stops[$key]);
            $at = $stops[$key];
        }

        return $total;
    }
}
