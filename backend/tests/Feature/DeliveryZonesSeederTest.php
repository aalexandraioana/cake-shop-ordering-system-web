<?php

namespace Tests\Feature;

use App\Models\DeliveryZone;
use App\Models\Geocode;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DeliveryZonesSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

/** The three delivery zones come from the committed OpenStreetMap boundaries (D-019, D-033). */
class DeliveryZonesSeederTest extends TestCase
{
    use RefreshDatabase;

    private const OSM_IDS = ['Sibiu' => 9846497, 'Șelimbăr' => 9982546, 'Cisnădie' => 9982544];

    public function test_it_creates_the_three_zones_with_their_relation_and_closed_rings(): void
    {
        $this->seed(DeliveryZonesSeeder::class);

        $zones = DeliveryZone::query()->orderBy('id')->get();
        $this->assertSame(self::OSM_IDS, $zones->mapWithKeys(fn (DeliveryZone $z) => [$z->name => $z->osm_id])->all());

        foreach ($zones as $zone) {
            $this->assertNotEmpty($zone->polygons, $zone->name);
            foreach ($zone->polygons as $polygon) {
                $this->assertNotEmpty($polygon, $zone->name);
                foreach ($polygon as $ring) {
                    $this->assertGreaterThanOrEqual(4, count($ring), $zone->name);
                    $this->assertSame($ring[0], $ring[count($ring) - 1], "{$zone->name}: ring not closed");
                    $this->assertCount(2, $ring[0], $zone->name);
                }
            }
        }
    }

    public function test_each_zone_keeps_only_its_largest_part(): void
    {
        // D-033: Sibiu's relation has two parts in the file (283 and 769 points); only the main part is a zone.
        $this->seed(DeliveryZonesSeeder::class);

        foreach (DeliveryZone::query()->get() as $zone) {
            $this->assertCount(1, $zone->polygons, $zone->name);
        }
        $this->assertCount(769, DeliveryZone::query()->where('name', 'Sibiu')->sole()->polygons[0][0]);
    }

    public function test_a_second_run_creates_nothing_and_restores_a_changed_zone_from_the_file(): void
    {
        $this->seed(DeliveryZonesSeeder::class);
        $sibiu = DeliveryZone::query()->where('name', 'Sibiu')->sole();
        $fromFile = $sibiu->polygons;
        $sibiu->update(['osm_id' => 1, 'polygons' => [[[[0, 0], [1, 0], [1, 1], [0, 0]]]]]);

        $this->seed(DeliveryZonesSeeder::class);

        $this->assertSame(3, DeliveryZone::query()->count());
        $sibiu = $sibiu->fresh();
        $this->assertSame(9846497, $sibiu->osm_id);
        $this->assertSame($fromFile, $sibiu->polygons);
    }

    public function test_a_changed_boundary_rechecks_the_cached_addresses_without_a_lookup(): void
    {
        Http::fake();
        $this->seed(DeliveryZonesSeeder::class);
        $sibiu = DeliveryZone::query()->where('name', 'Sibiu')->sole();
        $inside = Geocode::query()->create(['query' => 'a', 'lat' => 45.8056, 'lng' => 24.1558, 'zone_id' => null]);
        $outside = Geocode::query()->create(['query' => 'b', 'lat' => 45.7266, 'lng' => 24.3750, 'zone_id' => $sibiu->id]);
        $sibiu->update(['polygons' => [[[[0, 0], [1, 0], [1, 1], [0, 0]]]]]);

        $this->seed(DeliveryZonesSeeder::class);

        $this->assertSame($sibiu->id, $inside->fresh()->zone_id);
        $this->assertNull($outside->fresh()->zone_id);
        Http::assertNothingSent();
    }

    public function test_an_interrupted_recheck_leaves_the_old_boundary_so_the_next_run_repeats_it(): void
    {
        $this->seed(DeliveryZonesSeeder::class);
        $sibiu = DeliveryZone::query()->where('name', 'Sibiu')->sole();
        $old = [[[[0, 0], [1, 0], [1, 1], [0, 0]]]];
        $sibiu->update(['polygons' => $old]);
        $geocode = Geocode::query()->create(['query' => 'a', 'lat' => 45.8056, 'lng' => 24.1558, 'zone_id' => null]);
        $fail = true;
        Geocode::updating(function () use (&$fail) {
            if ($fail) {
                throw new RuntimeException('interrupted');
            }
        });

        try {
            $this->seed(DeliveryZonesSeeder::class);
            $this->fail('The recheck was not interrupted.');
        } catch (RuntimeException $e) {
            $this->assertSame('interrupted', $e->getMessage());
        }
        $this->assertSame($old, $sibiu->fresh()->polygons);

        $fail = false;
        $this->seed(DeliveryZonesSeeder::class);
        $this->assertSame($sibiu->id, $geocode->fresh()->zone_id);
    }

    public function test_real_points_inside_each_zone_are_found_in_that_zone(): void
    {
        $this->seed(DeliveryZonesSeeder::class);

        // The lookup response carries no centroid. Each point was derived from the committed file: the middle of
        // a horizontal chord through the part, chosen as the one farthest from every zone's boundary (the
        // distance is in the comment), so no rounding or vertex can put it on an edge or in another zone.
        $points = [
            ['Sibiu', 45.8056, 24.1558],     // main part, 2.8 km from any zone boundary
            ['Șelimbăr', 45.7409, 24.2176],  // 2.5 km from any zone boundary
            ['Cisnădie', 45.5722, 24.0356],  // 3.0 km from any zone boundary
        ];

        foreach ($points as [$name, $lat, $lng]) {
            $this->assertSame($name, DeliveryZone::containing($lat, $lng)?->name, "($lat, $lng)");
        }
    }

    public function test_points_outside_all_three_zones_are_in_no_zone(): void
    {
        $this->seed(DeliveryZonesSeeder::class);

        // Just beyond the bounding box of all three zones, computed from the stored boundaries.
        $points = collect(DeliveryZone::query()->get())
            ->flatMap(fn (DeliveryZone $z) => collect($z->polygons)->flatten(2))
            ->all();
        $lngs = array_column($points, 0);
        $lats = array_column($points, 1);
        [$west, $east, $south, $north] = [min($lngs), max($lngs), min($lats), max($lats)];
        $midLng = ($west + $east) / 2;
        $midLat = ($south + $north) / 2;

        $outside = [
            [$north + 0.01, $midLng],
            [$south - 0.01, $midLng],
            [$midLat, $west - 0.01],
            [$midLat, $east + 0.01],
            // Inside that box but in no zone: derived from the committed file as the grid point
            // farthest (15 km) from every zone boundary, south-east of Cisnădie.
            [45.5334, 24.2834],
            // Sibiu's separate mountain part (Păltiniș) is not a zone (D-033, Q-026): this point is 410 m inside
            // it, derived from the committed file like the inside points.
            [45.6589, 23.9296],
        ];

        foreach ($outside as [$lat, $lng]) {
            $this->assertNull(DeliveryZone::containing($lat, $lng), "($lat, $lng)");
        }
    }

    public function test_the_database_seeder_seeds_the_zones(): void
    {
        config(['test_accounts.passwords' => [
            'owner' => 'pw-owner-1', 'confectioner' => 'pw-confectioner-1', 'courier' => 'pw-courier-1', 'customer' => 'pw-customer-1',
        ]]);

        $this->seed(DatabaseSeeder::class);

        $this->assertSame(['Cisnădie', 'Sibiu', 'Șelimbăr'], DeliveryZone::query()->pluck('name')->sort()->values()->all());
    }
}
