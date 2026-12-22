<?php

namespace App\Support;

/**
 * The courier's route for one day (plan 15, T-02): from the shop, the nearest stop first, then 2-opt while it shortens
 * the drive. Distances are the straight line × 1.3 for the roads (D-007), driven at 25 km/h with 5 minutes at each
 * stop (D-026). A route fits when every stop is reached within 2 hours of leaving the shop (D-011): the courier leaves
 * so the first stop is reached as the window opens, and the 3-hour window is then never the tighter limit. The drive
 * back to the shop does not count, as the cakes are out of the car by then. Points are [lat, lng].
 */
final class RoutePlanner
{
    /** Strada Octav Doicescu, Cisnădie (D-026), as OpenStreetMap places the street. */
    public const SHOP = [45.760752, 24.146758];

    private const ROAD_FACTOR = 1.3;

    private const KM_PER_HOUR = 25;

    private const MINUTES_AT_A_STOP = 5;

    private const MAX_MINUTES_IN_THE_CAR = 120;

    private const EARTH_KM = 6371;

    /**
     * @param  array<int|string, array{0: float, 1: float}>  $stops
     * @return list<int|string> the keys in visiting order
     */
    public static function order(array $stops): array
    {
        $route = self::nearestFirst($stops);

        // 2-opt on a path with a fixed start: reverse a stretch while that shortens the drive.
        $best = self::drive($route, $stops);
        do {
            $better = false;
            for ($i = 0; $i < count($route) - 1; $i++) {
                for ($j = $i + 1; $j < count($route); $j++) {
                    $tried = [...array_slice($route, 0, $i), ...array_reverse(array_slice($route, $i, $j - $i + 1)), ...array_slice($route, $j + 1)];
                    $drive = self::drive($tried, $stops);
                    if ($drive < $best - 1e-9) {
                        [$route, $best, $better] = [$tried, $drive, true];
                    }
                }
            }
        } while ($better);

        return $route;
    }

    /**
     * Minutes from leaving the shop to reaching each stop, visited in the order given.
     *
     * @param  array<int|string, array{0: float, 1: float}>  $ordered
     * @return array<int|string, float>
     */
    public static function arrivals(array $ordered): array
    {
        $at = self::SHOP;
        $clock = 0.0;
        $arrivals = [];
        foreach ($ordered as $key => $point) {
            $clock += self::minutes($at, $point);
            $arrivals[$key] = $clock;
            $clock += self::MINUTES_AT_A_STOP;
            $at = $point;
        }

        return $arrivals;
    }

    /** @param array<int|string, array{0: float, 1: float}> $stops */
    public static function fits(array $stops): bool
    {
        $ordered = array_combine($order = self::order($stops), array_map(fn ($key) => $stops[$key], $order));

        return max([0.0, ...self::arrivals($ordered)]) <= self::MAX_MINUTES_IN_THE_CAR;
    }

    /** Minutes of driving between two points. */
    public static function minutes(array $from, array $to): float
    {
        [$lat1, $lng1, $lat2, $lng2] = array_map('deg2rad', [$from[0], $from[1], $to[0], $to[1]]);
        $h = sin(($lat2 - $lat1) / 2) ** 2 + cos($lat1) * cos($lat2) * sin(($lng2 - $lng1) / 2) ** 2;
        $km = 2 * self::EARTH_KM * asin(min(1.0, sqrt($h)));

        return $km * self::ROAD_FACTOR / self::KM_PER_HOUR * 60;
    }

    /** @return list<int|string> */
    private static function nearestFirst(array $stops): array
    {
        $left = $stops;
        $at = self::SHOP;
        $route = [];
        while ($left !== []) {
            $next = null;
            $nearest = INF;
            foreach ($left as $key => $point) {
                $minutes = self::minutes($at, $point);
                if ($minutes < $nearest) {
                    [$next, $nearest] = [$key, $minutes];
                }
            }
            $route[] = $next;
            $at = $left[$next];
            unset($left[$next]);
        }

        return $route;
    }

    /** Minutes of driving from the shop to the last stop, in this order. */
    private static function drive(array $route, array $stops): float
    {
        $at = self::SHOP;
        $total = 0.0;
        foreach ($route as $key) {
            $total += self::minutes($at, $stops[$key]);
            $at = $stops[$key];
        }

        return $total;
    }
}
