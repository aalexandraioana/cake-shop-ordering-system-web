<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** The courier's route for one day (D-019). */
// Nothing fillable: the server builds the route and assigns the courier (forceFill / forceCreate).
#[Fillable([])]
class Route extends Model
{
    protected function casts(): array
    {
        return ['date' => 'date', 'started_at' => 'datetime'];
    }

    public function courier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'courier_id');
    }

    /** The stops in route order. */
    public function stops(): HasMany
    {
        return $this->hasMany(RouteStop::class)->orderBy('position');
    }
}
