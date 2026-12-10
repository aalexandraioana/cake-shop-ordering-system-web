<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A day the owner marked busy, closed or without deliveries (D-008), keyed by its date (D-029). */
#[Fillable(['date', 'is_busy', 'is_closed', 'is_no_delivery'])]
class CalendarDay extends Model
{
    protected $primaryKey = 'date';

    protected $keyType = 'string';

    public $incrementing = false;

    protected function casts(): array
    {
        return ['date' => 'date', 'is_busy' => 'boolean', 'is_closed' => 'boolean', 'is_no_delivery' => 'boolean'];
    }

    public function capacities(): HasMany
    {
        return $this->hasMany(DayCapacity::class, 'date', 'date');
    }
}
