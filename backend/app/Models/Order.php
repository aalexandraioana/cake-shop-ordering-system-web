<?php

namespace App\Models;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use Database\Factories\OrderFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/** A customer's order: one or more products, one date, delivery or pickup (D-018). */
// Only what the customer types. The server sets the owner, status, production date, address match,
// estimate and simulation flag on purpose (forceFill), never from request input (AGENTS.md §4).
#[Fillable(['fulfilment', 'fulfilment_date', 'address', 'phone', 'recipient_name'])]
class Order extends Model
{
    /** @use HasFactory<OrderFactory> */
    use HasFactory;

    /**
     * A pickup nobody came for yet. Not only "ready for pickup": it can go before the clock sets that at 10:00
     * (AdvanceOrders), and the clock may have been off all that day.
     */
    public const TO_PICK_UP = [OrderStatus::Confirmed, OrderStatus::InProduction, OrderStatus::ReadyForPickup];

    /** It reached its end (D-020): nothing more happens with it. */
    public const ENDED = [OrderStatus::Delivered, OrderStatus::PickedUp, OrderStatus::Cancelled];

    protected function casts(): array
    {
        return [
            'status' => OrderStatus::class,
            'fulfilment' => Fulfilment::class,
            'fulfilment_date' => 'date',
            'production_date' => 'date',
            'estimate' => 'decimal:2',
            'is_simulation' => 'boolean',
            'pickup_instead' => 'boolean',
            'cancelled_at' => 'datetime',
            'picked_up_at' => 'datetime',
            'status_before_pickup' => OrderStatus::class,
        ];
    }

    /** The last day the customer can change or cancel it, until midnight: the one before the production day (D-008). */
    public function changeUntil(): Carbon
    {
        return $this->production_date->copy()->subDay();
    }

    /** One waiting for its customer too: that is how a proposal is answered (D-024). */
    public function canChange(): bool
    {
        return in_array($this->status, [OrderStatus::Confirmed, OrderStatus::WaitingForCustomer], true) && today()->lte($this->changeUntil());
    }

    /**
     * Nothing more happens with it: it reached its end, or its day has passed (D-017).
     *
     * @param  string|null  $collectUntil  the last day a pickup can be collected (D-020), when it is not its own
     */
    public function isFinished(?string $collectUntil = null): bool
    {
        return in_array($this->status, self::ENDED, true)
            || ($collectUntil ?? $this->fulfilment_date->toDateString()) < today()->toDateString();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function geocode(): BelongsTo
    {
        return $this->belongsTo(Geocode::class);
    }

    public function proposals(): HasMany
    {
        return $this->hasMany(RescheduleProposal::class);
    }

    /** The one that counts: the open one while the order waits for its customer. */
    public function latestProposal(): HasOne
    {
        return $this->hasOne(RescheduleProposal::class)->latestOfMany();
    }

    /** @param 'accepted'|'declined' $status */
    public function closeProposal(string $status, bool $answered = true): void
    {
        $this->proposals()->where('status', 'open')->update(['status' => $status, 'answered_at' => $answered ? now() : null]);
    }

    public function routeStop(): HasOne
    {
        return $this->hasOne(RouteStop::class);
    }
}
