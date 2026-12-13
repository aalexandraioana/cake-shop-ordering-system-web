<?php

namespace App\Support;

/** The zone check, without PostGIS (D-002): is a point inside a multipolygon? */
class PointInPolygon
{
    /** Degrees; well under a millimetre on the ground. */
    private const TOLERANCE = 1e-9;

    /**
     * A multipolygon is a list of polygons, each a list of rings of [lng, lat] points: the outer ring first,
     * then its holes. Inside any polygon is inside; a point on a ring counts as inside (D-033).
     */
    public static function inMultiPolygon(array $polygons, float $lng, float $lat): bool
    {
        foreach ($polygons as $rings) {
            if (self::inPolygon($rings, $lng, $lat)) {
                return true;
            }
        }

        return false;
    }

    private static function inPolygon(array $rings, float $lng, float $lat): bool
    {
        $inside = false;

        foreach ($rings as $ring) {
            $count = count($ring);

            for ($i = 0, $j = $count - 1; $i < $count; $j = $i++) {
                [$xi, $yi] = $ring[$i];
                [$xj, $yj] = $ring[$j];

                if (self::onSegment($lng, $lat, $xi, $yi, $xj, $yj)) {
                    return true;
                }

                // Even-odd ray cast towards +lng over every ring, so holes flip the result back. The half-open
                // test (one end above, the other not) counts a ray through a vertex once.
                if (($yi > $lat) !== ($yj > $lat) && $lng < ($xj - $xi) * ($lat - $yi) / ($yj - $yi) + $xi) {
                    $inside = ! $inside;
                }
            }
        }

        return $inside;
    }

    private static function onSegment(float $x, float $y, float $x1, float $y1, float $x2, float $y2): bool
    {
        if ($x < min($x1, $x2) - self::TOLERANCE || $x > max($x1, $x2) + self::TOLERANCE
            || $y < min($y1, $y2) - self::TOLERANCE || $y > max($y1, $y2) + self::TOLERANCE) {
            return false;
        }

        // Distance from the point to the line through the segment.
        $length = hypot($x2 - $x1, $y2 - $y1);
        if ($length == 0.0) {
            return true;
        }

        return abs(($x2 - $x1) * ($y - $y1) - ($y2 - $y1) * ($x - $x1)) / $length <= self::TOLERANCE;
    }
}
