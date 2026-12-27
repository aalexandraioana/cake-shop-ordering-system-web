<?php

namespace App\Models;

use Database\Factories\OrderItemFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One product in an order: a cake by weight, a box product by boxes or a single piece by pieces, with its price snapshot and units. */
// Only what the customer chooses. Price, extras, estimate, units, the photo path and the order are set by the
// server (forceFill), never from request input (AGENTS.md §4, D-028).
#[Fillable(['product_id', 'weight_g', 'boxes', 'pieces', 'message', 'figurines', 'notes'])]
class OrderItem extends Model
{
    /** @use HasFactory<OrderItemFactory> */
    use HasFactory;

    /** Nothing of it is made yet: for a changed product, or an order moved to another day. */
    public const NO_TICKS = ['produced_at' => null, 'message_done_at' => null, 'figurines_done_at' => null];

    protected function casts(): array
    {
        return [
            'weight_g' => 'integer',
            'boxes' => 'integer',
            'pieces' => 'integer',
            'figurines' => 'boolean',
            'price_per_100g' => 'decimal:2',
            'price_per_piece' => 'decimal:2',
            'extras' => 'decimal:2',
            'estimate' => 'decimal:2',
            'units' => 'integer',
            'produced_at' => 'datetime',
            'message_done_at' => 'datetime',
            'figurines_done_at' => 'datetime',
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
