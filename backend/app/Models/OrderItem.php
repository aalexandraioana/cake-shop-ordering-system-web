<?php

namespace App\Models;

use Database\Factories\OrderItemFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One product in an order: a cake by weight or a box product by boxes, with its price snapshot and units. */
#[Fillable(['order_id', 'product_id', 'weight_g', 'boxes', 'message', 'figurines', 'notes', 'reference_photo_path',
    'price_per_100g', 'extras', 'estimate', 'units', 'produced_at'])]
class OrderItem extends Model
{
    /** @use HasFactory<OrderItemFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'weight_g' => 'integer',
            'boxes' => 'integer',
            'figurines' => 'boolean',
            'price_per_100g' => 'decimal:2',
            'extras' => 'decimal:2',
            'estimate' => 'decimal:2',
            'units' => 'integer',
            'produced_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
