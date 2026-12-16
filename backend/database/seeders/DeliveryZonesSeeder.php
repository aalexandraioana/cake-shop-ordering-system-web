<?php

namespace Database\Seeders;

use App\Models\DeliveryZone;
use App\Models\Geocode;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * The three delivery zones (D-019, D-033) from the committed OpenStreetMap boundaries; provenance and
 * licence in database/data/README.md. Safe to re-run: the deploy seeds every time (D-006), and a zone
 * always matches the file afterwards.
 */
class DeliveryZonesSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('data/delivery-zones.geojson');
        if (! is_file($path)) {
            throw new RuntimeException("Delivery zones file missing: $path");
        }

        $features = json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR)['features'] ?? [];

        // Together: an interrupted recheck also undoes the new boundary, so the next run repeats both.
        DB::transaction(function () use ($features, $path) {
            $changed = false;
            foreach ($features as $feature) {
                $name = $feature['properties']['name'] ?? null;
                $osmId = $feature['properties']['osm_id'] ?? null;
                if (blank($name) || blank($osmId)) {
                    throw new RuntimeException("A feature in $path has no name or osm_id.");
                }

                // Stored as a multipolygon (see the delivery_zones migration) of one polygon: a unit made of separate
                // parts keeps only its largest, the town itself (D-033: Sibiu's Păltiniș is not a zone).
                $geometry = $feature['geometry'];
                $polygons = match ($geometry['type']) {
                    'Polygon' => [$geometry['coordinates']],
                    'MultiPolygon' => $geometry['coordinates'],
                    default => throw new RuntimeException("Zone $name: unexpected geometry {$geometry['type']}."),
                };
                $largest = collect($polygons)->sortByDesc(fn (array $polygon) => self::area($polygon[0]))->first();

                $zone = DeliveryZone::query()->updateOrCreate(['name' => $name], ['osm_id' => $osmId, 'polygons' => [$largest]]);
                $changed = $changed || $zone->wasRecentlyCreated || $zone->wasChanged('polygons');
            }

            // The cached addresses keep their point; only their zone depends on the boundaries (D-007: no new lookup).
            if ($changed) {
                Geocode::query()->each(fn (Geocode $g) => $g->update(['zone_id' => DeliveryZone::containing($g->lat, $g->lng)?->id]));
            }
        });
    }

    /** The area enclosed by a ring of [lng, lat] points (shoelace), in square degrees: only for comparing parts. */
    private static function area(array $ring): float
    {
        $sum = 0.0;
        for ($i = 0, $j = count($ring) - 1; $i < count($ring); $j = $i++) {
            $sum += $ring[$j][0] * $ring[$i][1] - $ring[$i][0] * $ring[$j][1];
        }

        return abs($sum) / 2;
    }
}
