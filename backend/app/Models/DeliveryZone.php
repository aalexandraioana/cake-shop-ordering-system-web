<?php

namespace App\Models;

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
}
