<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Mail\OrderEmail;
use App\Models\Order;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/**
 * The customer accepts the day proposed for an order (D-020, D-024), until midnight before its production day. The order
 * already has its place there, so no capacity changes and only its own row is held.
 */
class AcceptProposal
{
    /**
     * Accepted again, because the answer was lost, it is returned as it is.
     *
     * @param  string  $date  the day the customer saw: another may have been proposed since
     *
     * @throws ConflictHttpException "changed": another day is proposed now; "too_late": nothing to accept any more
     */
    public function accept(User $customer, int $id, string $date): Order
    {
        $order = DB::transaction(function () use ($customer, $id, $date) {
            $order = $customer->orders()->lockForUpdate()->findOrFail($id);
            $same = $order->fulfilment_date->toDateString() === $date;
            if ($same && $order->status === OrderStatus::Confirmed && $order->latestProposal?->status === 'accepted') {
                return $order;
            }
            if ($order->status !== OrderStatus::WaitingForCustomer || ! $order->canChange()) {
                throw new ConflictHttpException('too_late');
            }
            if (! $same) {
                throw new ConflictHttpException('changed');
            }
            $order->closeProposal('accepted');
            $order->forceFill(['status' => OrderStatus::Confirmed])->save();

            return $order;
        });
        // Accepted now, not before (D-013).
        if ($order->wasChanged('status')) {
            Mail::queue(new OrderEmail($order, 'confirmed'));
        }

        return $order;
    }
}
