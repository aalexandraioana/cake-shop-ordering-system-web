<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Mail\OrderEmail;
use App\Models\CalendarDay;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

/**
 * Cancels a customer's order until midnight before its production day (D-008, D-020), which gives its place back. It
 * holds the production day's calendar_days row first, as placing an order does (PATTERN-003).
 */
class CancelOrder
{
    /** Null when it is too late, or the order is being made; an order already cancelled is returned as it is. */
    public function cancel(User $customer, int $id): ?Order
    {
        $production = $customer->orders()->findOrFail($id)->production_date->toDateString();

        $order = DB::transaction(function () use ($customer, $id, $production) {
            CalendarDay::hold($production);

            $order = $customer->orders()->lockForUpdate()->findOrFail($id);
            if ($order->status === OrderStatus::Cancelled) {
                return $order;
            }
            if (! $order->canChange()) {
                return null;
            }
            $order->closeProposal('declined');
            // Without its one-time id, the same basket sent again is a new order, not this one (C-007).
            $order->forceFill(['status' => OrderStatus::Cancelled, 'cancelled_at' => now(), 'request_id' => null])->save();

            return $order;
        });
        // Cancelled now, not before (D-013).
        if ($order?->wasChanged('status')) {
            Mail::queue(new OrderEmail($order, 'cancelled'));
        }

        return $order;
    }
}
