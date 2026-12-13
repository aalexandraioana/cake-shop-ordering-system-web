<?php

namespace Database\Seeders;

use App\Models\DeliveryZone;
use Illuminate\Database\Seeder;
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

        foreach ($features as $feature) {
            $name = $feature['properties']['name'] ?? null;
            $osmId = $feature['properties']['osm_id'] ?? null;
            if (blank($name) || blank($osmId)) {
                throw new RuntimeException("A feature in $path has no name or osm_id.");
            }

            // Stored as a multipolygon (see the delivery_zones migration): a single Polygon becomes a list of one.
            $geometry = $feature['geometry'];
            $polygons = match ($geometry['type']) {
                'Polygon' => [$geometry['coordinates']],
                'MultiPolygon' => $geometry['coordinates'],
                default => throw new RuntimeException("Zone $name: unexpected geometry {$geometry['type']}."),
            };

            DeliveryZone::query()->updateOrCreate(['name' => $name], ['osm_id' => $osmId, 'polygons' => $polygons]);
        }
    }
}
