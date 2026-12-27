<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A new date offered instead of cancelling (Q-020, D-024): open, accepted or declined. Declined without `answered_at`,
 * nobody answered it, or the owner proposed another day meanwhile.
 */
// Nothing fillable: the server creates and answers proposals (forceFill / forceCreate).
#[Fillable([])]
class RescheduleProposal extends Model
{
    protected function casts(): array
    {
        return ['original_date' => 'date', 'proposed_date' => 'date', 'answered_at' => 'datetime'];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }
}
