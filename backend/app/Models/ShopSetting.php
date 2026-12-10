<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** The shop's one settings row: the two notice values (D-008). */
#[Fillable(['notice_days', 'busy_notice_days'])]
class ShopSetting extends Model
{
    protected function casts(): array
    {
        return ['notice_days' => 'integer', 'busy_notice_days' => 'integer'];
    }
}
