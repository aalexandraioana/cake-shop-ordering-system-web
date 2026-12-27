<?php

namespace App\Console\Commands;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Services\Feasibility;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

/**
 * Deletes reference and delivery photos once 30 days have passed since the order was fulfilled or ended (D-028). The file
 * goes first, then its record: a file that cannot be deleted keeps its record and is tried again the next night.
 */
#[Signature('photos:delete-old')]
#[Description('Delete customers\' reference and delivery photos 30 days after their order was fulfilled or ended')]
class DeleteOldPhotos extends Command
{
    private const KEPT_DAYS = 30;

    public function handle(Feasibility $feasibility): int
    {
        $limit = today()->subDays(self::KEPT_DAYS)->toDateString();
        $failed = 0;
        // An order never ends before its day, unless it was cancelled.
        $orders = Order::query()
            ->where(fn (Builder $either) => $either->where('fulfilment_date', '<', $limit)->orWhere('status', OrderStatus::Cancelled))
            ->where(fn (Builder $either) => $either
                ->whereHas('items', fn (Builder $items) => $items->whereNotNull('reference_photo_path'))
                ->orWhereHas('routeStop', fn (Builder $stop) => $stop->whereNotNull('photo_path')))
            ->with(['items', 'routeStop']);

        foreach ($orders->lazyById() as $order) {
            if ($this->ended($order, $feasibility) >= $limit) {
                continue;
            }
            foreach ($order->items as $item) {
                $failed += $this->delete($item, 'reference_photo_path') ? 0 : 1;
            }
            if ($order->routeStop !== null) {
                $failed += $this->delete($order->routeStop, 'photo_path') ? 0 : 1;
            }
        }
        if ($failed > 0) {
            Log::error("photos:delete-old: {$failed} photos could not be deleted; tried again the next night");
        }

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }

    /** The day it was fulfilled or ended, as Y-m-d. */
    private function ended(Order $order, Feasibility $feasibility): string
    {
        $day = $order->fulfilment_date->toDateString();

        return match ($order->status) {
            OrderStatus::Cancelled => $order->cancelled_at?->toDateString() ?? $day,
            OrderStatus::PickedUp => $order->picked_up_at?->toDateString() ?? $day,
            // Never collected: it could be until the next open day (D-020).
            OrderStatus::ReadyForPickup => $feasibility->nextOpenDay($day),
            default => $day,
        };
    }

    private function delete(Model $record, string $column): bool
    {
        if ($record->$column === null) {
            return true;
        }
        if (! Storage::disk('local')->delete($record->$column)) {
            return false;
        }

        return $record->forceFill([$column => null])->save();
    }
}
