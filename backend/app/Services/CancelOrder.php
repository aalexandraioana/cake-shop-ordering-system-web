<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Cancels a customer's order until midnight before its production day (D-008, D-020), which gives its place back. It
 * holds the production day's calendar_days row first, as placing an order does (PATTERN-003).
 */
class CancelOrder
{
    /** Null when it is too late, or the order is past "confirmed"; an order already cancelled is returned as it is. */
    public function cancel(User $customer, int $id): ?Order
    {
        $production = $customer->orders()->findOrFail($id)->production_date->toDateString();

        return DB::transaction(function () use ($customer, $id, $production) {
            $now = now();
            DB::table('calendar_days')->insertOrIgnore(['date' => $production, 'created_at' => $now, 'updated_at' => $now]);
            DB::table('calendar_days')->where('date', $production)->lockForUpdate()->first();

            $order = $customer->orders()->lockForUpdate()->findOrFail($id);
            if ($order->status === OrderStatus::Cancelled) {
                return $order;
            }
            if (! $order->canChange()) {
                return null;
            }
            // Without its one-time id, the same basket sent again is a new order, not this one (C-007).
            $order->forceFill(['status' => OrderStatus::Cancelled, 'cancelled_at' => $now, 'request_id' => null])->save();

            return $order;
        });
    }
}
