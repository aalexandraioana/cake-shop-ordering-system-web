<?php

namespace App\Models;

use App\Support\PointInPolygon;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A locality's official boundary from OpenStreetMap (D-019), as coordinate lists (D-002). */
#[Fillable(['name', 'osm_id', 'polygons'])]
// The boundary has thousands of points: never sent along with a zone; read it only for the zone check.
#[Hidden(['polygons'])]
class DeliveryZone extends Model
{
    protected function casts(): array
    {
        return ['polygons' => 'array'];
    }

    public function geocodes(): HasMany
    {
        return $this->hasMany(Geocode::class, 'zone_id');
    }

    /** Is the point in this zone? Its boundary counts as inside (D-033). */
    public function contains(float $lat, float $lng): bool
    {
        return PointInPolygon::inMultiPolygon($this->polygons, $lng, $lat);
    }

    /** The zone the point is in, or none: outside every zone. */
    public static function containing(float $lat, float $lng): ?self
    {
        return self::query()->get()->first(fn (self $zone) => $zone->contains($lat, $lng));
    }
}
