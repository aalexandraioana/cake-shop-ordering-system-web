<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One delivery on a route: its position, estimated arrival, photo or problem (D-017). */
// Only the problem the courier types; position, times and the photo path are set by the server (D-017, D-028).
#[Fillable(['problem'])]
class RouteStop extends Model
{
    protected function casts(): array
    {
        return ['position' => 'integer', 'eta' => 'datetime', 'delivered_at' => 'datetime'];
    }

    public function route(): BelongsTo
    {
        return $this->belongsTo(Route::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
