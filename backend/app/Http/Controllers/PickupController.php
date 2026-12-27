<?php

namespace App\Http\Controllers;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Services\Feasibility;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * "Comenzi ridicate astăzi", the owner's only (D-025, contract C-008): today's pickups and the day's failed
 * deliveries (D-017), with who comes for them, each marked picked up or put back the same day. An order not collected on
 * its day is there on the next open day too (D-020).
 */
class PickupController extends Controller
{
    private const ERROR_CODES = ['required' => 'required', 'boolean' => 'invalid'];

    /** Names, emails and phone numbers: never kept by a shared computer's browser. */
    private const NOT_STORED = ['Cache-Control' => 'private, no-store'];

    public function __construct(private Feasibility $feasibility) {}

    public function index(): JsonResponse
    {
        $today = today()->toDateString();

        return response()->json([
            'date' => $today,
            ...$this->feasibility->hours($today, Fulfilment::Pickup),
            'orders' => $this->todays()->with(['user', 'items' => fn ($items) => $items->orderBy('id'), 'items.product'])
                ->orderBy('fulfilment_date')->orderBy('id')->get()->map($this->present(...)),
        ], 200, self::NOT_STORED);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $request->validate(['picked_up' => ['bail', 'required', 'boolean']], self::ERROR_CODES);
        $pickedUp = $request->boolean('picked_up');

        // The row is held, so two taps at once cannot save "picked up" as the status to put back.
        $order = DB::transaction(function () use ($id, $pickedUp) {
            $order = $this->todays()->lockForUpdate()->findOrFail($id);
            if ($pickedUp && $order->status !== OrderStatus::PickedUp) {
                $order->forceFill(['status_before_pickup' => $order->status, 'status' => OrderStatus::PickedUp, 'picked_up_at' => now()])->save();
            } elseif (! $pickedUp && $order->status === OrderStatus::PickedUp) {
                $order->forceFill(['status' => $order->status_before_pickup, 'status_before_pickup' => null, 'picked_up_at' => null])->save();
            }

            return $order;
        });

        return response()->json($this->present($order), 200, self::NOT_STORED);
    }

    private function todays(): Builder
    {
        $today = today()->toDateString();
        // Today's, and those not collected since the last open day; on a closed day, only its own.
        $since = $this->feasibility->collectableSince() ?? $today;

        return Order::query()->where(fn (Builder $any) => $any
            ->where(fn (Builder $pickup) => $pickup->whereBetween('fulfilment_date', [$since, $today])->where('fulfilment', Fulfilment::Pickup)->whereIn('status', Order::TO_PICK_UP))
            ->orWhere(fn (Builder $failed) => $failed->where('fulfilment_date', $today)->where('fulfilment', Fulfilment::Delivery)->where('status', OrderStatus::Unfulfilled))
            ->orWhere(fn (Builder $taken) => $taken->where('status', OrderStatus::PickedUp)->whereDate('picked_up_at', $today)));
    }

    private function present(Order $order): array
    {
        return [
            'id' => $order->id,
            'failed_delivery' => $order->fulfilment === Fulfilment::Delivery,
            // Its own day, when it was not collected then.
            ...($order->fulfilment_date->lt(today()) ? ['since' => $order->fulfilment_date->toDateString()] : []),
            'picked_up_at' => $order->picked_up_at?->format('H:i'),
            'customer' => $order->user->name,
            'recipient' => $order->recipient_name,
            'email' => $order->user->email,
            'phone' => $order->phone,
            'items' => $order->items->map(fn (OrderItem $item) => [
                'name' => $item->product->name,
                'weight_g' => $item->weight_g,
                'boxes' => $item->boxes,
                'pieces' => $item->pieces,
            ]),
        ];
    }
}
