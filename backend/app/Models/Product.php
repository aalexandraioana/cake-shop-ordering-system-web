<?php

namespace App\Models;

use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

/** A product from the shop's menu, priced in lei per 100 g (D-012) or, a single piece, per piece; texts in Romanian (D-030). */
#[Fillable(['category_id', 'name', 'description', 'price_per_100g', 'price_per_piece', 'box_weight_g', 'photo_path', 'active', 'position'])]
class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return ['price_per_100g' => 'decimal:2', 'price_per_piece' => 'decimal:2', 'box_weight_g' => 'integer', 'active' => 'boolean'];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /** By category position, then product position, then the order they were added; with the category loaded. */
    public function scopeInMenuOrder(Builder $query): void
    {
        $query->join('categories', 'categories.id', '=', 'products.category_id')
            ->orderBy('categories.position')
            ->orderBy('products.position')
            ->orderBy('products.id')
            ->select('products.*')
            ->with('category');
    }

    /** The product as the catalog (C-003) and the owner's menu (C-004) send it. */
    public function forCatalog(): array
    {
        return [
            'id' => $this->id,
            'category' => $this->category->key,
            'unit' => $this->category->unit->value,
            'name' => $this->name,
            'description' => $this->description,
            'price_per_100g' => $this->price_per_100g,
            'price_per_piece' => $this->price_per_piece,
            'box_weight_g' => $this->box_weight_g,
            'photo_url' => $this->photo_path === null ? null : Storage::disk('public')->url($this->photo_path),
        ];
    }
}
