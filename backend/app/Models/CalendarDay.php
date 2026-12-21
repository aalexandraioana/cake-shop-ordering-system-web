<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/** A day the owner marked busy, closed or without deliveries (D-008), keyed by its date (D-029). */
#[Fillable(['date', 'is_busy', 'is_closed', 'is_no_delivery'])]
class CalendarDay extends Model
{
    protected $primaryKey = 'date';

    protected $keyType = 'string';

    public $incrementing = false;

    /**
     * Holds production days until the transaction ends (PATTERN-003): creates a day's row if it has none, then locks it.
     * The earlier day first, so that two orders changing days with each other never wait for one another.
     */
    public static function hold(string ...$dates): void
    {
        sort($dates);
        $now = now();
        foreach (array_unique($dates) as $date) {
            DB::table('calendar_days')->insertOrIgnore(['date' => $date, 'created_at' => $now, 'updated_at' => $now]);
            DB::table('calendar_days')->where('date', $date)->lockForUpdate()->first();
        }
    }

    protected function casts(): array
    {
        return ['date' => 'date', 'is_busy' => 'boolean', 'is_closed' => 'boolean', 'is_no_delivery' => 'boolean'];
    }

    public function capacities(): HasMany
    {
        return $this->hasMany(DayCapacity::class, 'date', 'date');
    }
}
