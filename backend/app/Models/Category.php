<?php

namespace App\Models;

use App\Enums\CategoryUnit;
use Database\Factories\CategoryFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Cake, prăjituri, tarte or eclere (D-010), with its default daily capacity (D-009). */
#[Fillable(['key', 'unit', 'default_capacity', 'position'])]
class Category extends Model
{
    /** @use HasFactory<CategoryFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['unit' => CategoryUnit::class, 'default_capacity' => 'integer'];
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }
}
