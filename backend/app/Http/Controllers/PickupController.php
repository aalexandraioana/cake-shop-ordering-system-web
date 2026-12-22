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
 * deliveries (D-017), with who comes for them, each marked picked up or put back the same day.
 */
class PickupController extends Controller
{
    private const ERROR_CODES = ['required' => 'required', 'boolean' => 'invalid'];

    /** A pickup can go before plan 14 sets "ready for pickup" on its own. */
    private const TO_PICK_UP = [OrderStatus::Confirmed, OrderStatus::InProduction, OrderStatus::ReadyForPickup];

    public function index(Feasibility $feasibility): JsonResponse
    {
        $today = today()->toDateString();

        return response()->json([
            'date' => $today,
            ...$feasibility->hours($today, Fulfilment::Pickup),
            'orders' => $this->todays()->with(['user', 'items' => fn ($items) => $items->orderBy('id'), 'items.product'])
                ->orderBy('id')->get()->map($this->present(...)),
        ]);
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

        return response()->json($this->present($order));
    }

    private function todays(): Builder
    {
        return Order::query()->where('fulfilment_date', today()->toDateString())->where(fn (Builder $either) => $either
            ->where(fn (Builder $pickup) => $pickup->where('fulfilment', Fulfilment::Pickup)->whereIn('status', self::TO_PICK_UP))
            ->orWhere(fn (Builder $failed) => $failed->where('fulfilment', Fulfilment::Delivery)->where('status', OrderStatus::Unfulfilled))
            ->orWhere('status', OrderStatus::PickedUp));
    }

    private function present(Order $order): array
    {
        return [
            'id' => $order->id,
            'failed_delivery' => $order->fulfilment === Fulfilment::Delivery,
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
