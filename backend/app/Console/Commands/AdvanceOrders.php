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
 * production", today's pickups are "ready for pickup". It runs every few minutes and moves only the orders that have not
 * moved yet, so a run missed at 10:00 is made up for and nobody is emailed twice.
 */
#[Signature('orders:advance')]
#[Description('From 10:00: put today\'s production "in production" and today\'s pickups "ready for pickup", with their emails')]
class AdvanceOrders extends Command
{
    private const FROM = '10:00';

    public function handle(): int
    {
        if (now()->format('H:i') < self::FROM) {
            return self::SUCCESS;
        }
        $today = today()->toDateString();
        $this->move(
            fn () => Order::query()->where('production_date', $today)->where('status', OrderStatus::Confirmed),
            OrderStatus::InProduction, 'in_production',
        );
        // Confirmed too: yesterday's run may have been missed.
        $this->move(
            fn () => Order::query()->where('fulfilment_date', $today)->where('fulfilment', Fulfilment::Pickup)
                ->whereIn('status', [OrderStatus::Confirmed, OrderStatus::InProduction]),
            OrderStatus::ReadyForPickup, 'ready',
        );

        return self::SUCCESS;
    }

    /** @param  callable(): Builder<Order>  $waiting  the orders still to move */
    private function move(callable $waiting, OrderStatus $status, string $email): void
    {
        foreach ($waiting()->orderBy('id')->pluck('id') as $id) {
            // Looked at again with the row held: the owner may be marking it picked up right now.
            $order = DB::transaction(function () use ($waiting, $id, $status) {
                $order = $waiting()->lockForUpdate()->find($id);
                $order?->forceFill(['status' => $status])->save();

                return $order;
            });
            if ($order !== null) {
                Mail::queue(new OrderEmail($order, $email));
            }
        }
    }
}
