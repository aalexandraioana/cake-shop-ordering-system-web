<?php

namespace App\Console\Commands;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Mail\OrderEmail;
use App\Models\Order;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

/**
 * The statuses the clock sets, from 10:00 (D-020, D-026), each with its email (D-013): what is made today is "in
 * production", today's pickups are "ready for pickup". At any hour, an order whose proposed day got no answer by midnight
 * before its production day is cancelled (D-020, D-024). It runs every few minutes and moves only the orders that have
 * not moved yet, so a run missed is made up for and nobody is emailed twice.
 */
#[Signature('orders:advance')]
#[Description('Cancel the orders whose proposed day got no answer; from 10:00, put today\'s production "in production" and today\'s pickups "ready for pickup", with their emails')]
class AdvanceOrders extends Command
{
    private const FROM = '10:00';

    public function handle(): int
    {
        $today = today()->toDateString();
        $this->move(
            fn () => Order::query()->where('production_date', '<=', $today)->where('status', OrderStatus::WaitingForCustomer),
            // As in CancelOrder: the same basket sent again is a new order.
            ['status' => OrderStatus::Cancelled, 'cancelled_at' => now(), 'request_id' => null], 'no_answer',
        );
        if (now()->format('H:i') < self::FROM) {
            return self::SUCCESS;
        }
        $this->move(
            fn () => Order::query()->where('production_date', $today)->where('status', OrderStatus::Confirmed),
            ['status' => OrderStatus::InProduction], 'in_production',
        );
        // Confirmed too: yesterday's run may have been missed.
        $this->move(
            fn () => Order::query()->where('fulfilment_date', $today)->where('fulfilment', Fulfilment::Pickup)
                ->whereIn('status', [OrderStatus::Confirmed, OrderStatus::InProduction]),
            ['status' => OrderStatus::ReadyForPickup], 'ready',
        );

        return self::SUCCESS;
    }

    /**
     * @param  callable(): Builder<Order>  $waiting  the orders still to move
     * @param  array<string, mixed>  $values  what they become
     */
    private function move(callable $waiting, array $values, string $email): void
    {
        foreach ($waiting()->orderBy('id')->pluck('id') as $id) {
            // Looked at again with the row held: the owner may be marking it picked up right now.
            $order = DB::transaction(function () use ($waiting, $id, $values) {
                $order = $waiting()->lockForUpdate()->find($id);
                // Only one without an answer has it open still.
                $order?->closeProposal('declined', answered: false);
                $order?->forceFill($values)->save();

                return $order;
            });
            if ($order !== null) {
                Mail::queue(new OrderEmail($order, $email));
            }
        }
    }
}
