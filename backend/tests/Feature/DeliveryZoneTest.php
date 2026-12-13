<?php

namespace Tests\Feature;

use App\Models\DeliveryZone;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The zone model checks a point against its stored boundary (D-002), boundary inside (D-033). */
class DeliveryZoneTest extends TestCase
{
    use RefreshDatabase;

    private function zone(string $name, float $lng, float $lat): DeliveryZone
    {
        // A synthetic 0.1° square with its south-west corner at (lng, lat); the real boundaries come in part 2.
        return DeliveryZone::query()->create(['name' => $name, 'polygons' => [[[
            [$lng, $lat], [$lng + 0.1, $lat], [$lng + 0.1, $lat + 0.1], [$lng, $lat + 0.1], [$lng, $lat],
        ]]]]);
    }

    public function test_a_zone_contains_a_point_given_as_latitude_then_longitude(): void
    {
        $zone = $this->zone('Synthetic', 24.1, 45.7);

        $this->assertTrue($zone->fresh()->contains(45.75, 24.15));
        $this->assertTrue($zone->fresh()->contains(45.7, 24.15));
        $this->assertFalse($zone->fresh()->contains(45.85, 24.15));
        $this->assertFalse($zone->fresh()->contains(24.15, 45.75));
    }

    public function test_the_zone_containing_a_point_is_found_or_none(): void
    {
        $west = $this->zone('West', 24.0, 45.7);
        $east = $this->zone('East', 24.3, 45.7);

        $this->assertTrue(DeliveryZone::containing(45.75, 24.05)->is($west));
        $this->assertTrue(DeliveryZone::containing(45.75, 24.35)->is($east));
        $this->assertNull(DeliveryZone::containing(45.75, 24.2));
    }
}
