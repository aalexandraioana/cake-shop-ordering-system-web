<?php

namespace Tests\Unit;

use App\Support\PointInPolygon;
use PHPUnit\Framework\TestCase;

/** The zone check (D-002): a multipolygon is a list of polygons, each a list of rings of [lng, lat]. */
class PointInPolygonTest extends TestCase
{
    private const SQUARE = [[[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]]];

    public function test_a_point_in_a_square_is_inside_and_one_beyond_it_is_outside(): void
    {
        $this->assertTrue(PointInPolygon::inMultiPolygon(self::SQUARE, 5, 5));
        $this->assertFalse(PointInPolygon::inMultiPolygon(self::SQUARE, 15, 5));
        $this->assertFalse(PointInPolygon::inMultiPolygon(self::SQUARE, 5, -1));
    }

    public function test_the_notch_of_a_concave_shape_is_outside(): void
    {
        // A U: two arms from x 0–3 and 7–10, joined by a base from y 0–3; the notch is x 3–7 above y 3.
        $u = [[[[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10], [0, 0]]]];

        $this->assertTrue(PointInPolygon::inMultiPolygon($u, 1, 8));
        $this->assertTrue(PointInPolygon::inMultiPolygon($u, 9, 8));
        $this->assertTrue(PointInPolygon::inMultiPolygon($u, 5, 1));
        $this->assertFalse(PointInPolygon::inMultiPolygon($u, 5, 8));
    }

    public function test_a_hole_is_outside_and_the_ring_around_it_is_inside(): void
    {
        $withHole = [[
            [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
            [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]],
        ]];

        $this->assertFalse(PointInPolygon::inMultiPolygon($withHole, 5, 5));
        $this->assertTrue(PointInPolygon::inMultiPolygon($withHole, 2, 5));
        $this->assertTrue(PointInPolygon::inMultiPolygon($withHole, 8, 8));
    }

    public function test_any_part_of_a_multipolygon_counts_and_the_gap_between_parts_does_not(): void
    {
        $twoParts = [
            [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]],
            [[[5, 0], [7, 0], [7, 2], [5, 2], [5, 0]]],
        ];

        $this->assertTrue(PointInPolygon::inMultiPolygon($twoParts, 1, 1));
        $this->assertTrue(PointInPolygon::inMultiPolygon($twoParts, 6, 1));
        $this->assertFalse(PointInPolygon::inMultiPolygon($twoParts, 3.5, 1));
    }

    public function test_a_ray_through_a_vertex_counts_it_once(): void
    {
        // A diamond: a ray from (2, 5) towards +lng passes exactly through the vertex (10, 5).
        $diamond = [[[[5, 0], [10, 5], [5, 10], [0, 5], [5, 0]]]];

        $this->assertTrue(PointInPolygon::inMultiPolygon($diamond, 2, 5));
        $this->assertFalse(PointInPolygon::inMultiPolygon($diamond, -2, 5));
        $this->assertFalse(PointInPolygon::inMultiPolygon($diamond, 12, 5));

        // A spike: the ray from (1, 5) touches the tip (6, 5) of a peak without crossing into it.
        $peak = [[[[0, 0], [10, 0], [10, 4], [8, 4], [6, 5], [4, 4], [0, 4], [0, 0]]]];

        $this->assertFalse(PointInPolygon::inMultiPolygon($peak, 1, 5));
    }

    public function test_a_point_on_an_edge_or_a_vertex_is_inside(): void
    {
        // D-033: the boundary counts as inside.
        $this->assertTrue(PointInPolygon::inMultiPolygon(self::SQUARE, 5, 0));
        $this->assertTrue(PointInPolygon::inMultiPolygon(self::SQUARE, 10, 5));
        $this->assertTrue(PointInPolygon::inMultiPolygon(self::SQUARE, 0, 0));
        $this->assertTrue(PointInPolygon::inMultiPolygon(self::SQUARE, 10, 10));

        $diamond = [[[[5, 0], [10, 5], [5, 10], [0, 5], [5, 0]]]];
        $this->assertTrue(PointInPolygon::inMultiPolygon($diamond, 7.5, 2.5));
        $this->assertFalse(PointInPolygon::inMultiPolygon($diamond, 7.5, 2.4));
    }

    public function test_the_arguments_are_longitude_then_latitude(): void
    {
        // A thin strip along lng 24–25 at lat 45–45.1: (24.5, 45.05) is inside, the swapped point is not.
        $strip = [[[[24, 45], [25, 45], [25, 45.1], [24, 45.1], [24, 45]]]];

        $this->assertTrue(PointInPolygon::inMultiPolygon($strip, 24.5, 45.05));
        $this->assertFalse(PointInPolygon::inMultiPolygon($strip, 45.05, 24.5));
    }

    public function test_an_empty_multipolygon_contains_nothing(): void
    {
        $this->assertFalse(PointInPolygon::inMultiPolygon([], 0, 0));
    }
}
