<?php

namespace App\Models;

use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A product from the shop's menu, priced in lei per 100 g (D-012); texts in Romanian (D-030). */
#[Fillable(['category_id', 'name', 'description', 'price_per_100g', 'box_weight_g', 'photo_path', 'active', 'position'])]
class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['price_per_100g' => 'decimal:2', 'box_weight_g' => 'integer', 'active' => 'boolean'];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }
}
