<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** The owner's capacity for one category on one production day (D-009). */
#[Fillable(['date', 'category_id', 'capacity'])]
class DayCapacity extends Model
{
    protected function casts(): array
    {
        return ['date' => 'date', 'capacity' => 'integer'];
    }

    public function calendarDay(): BelongsTo
    {
        return $this->belongsTo(CalendarDay::class, 'date', 'date');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }
}
