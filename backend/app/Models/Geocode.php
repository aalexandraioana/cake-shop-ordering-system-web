<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A cached geocoding result (D-007); zone_id is null outside every delivery zone. */
#[Fillable(['query', 'lat', 'lng', 'label', 'zone_id'])]
class Geocode extends Model
{
    protected function casts(): array
    {
        return ['lat' => 'float', 'lng' => 'float'];
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(DeliveryZone::class, 'zone_id');
    }
}
