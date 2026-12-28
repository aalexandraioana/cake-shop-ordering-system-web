<?php

namespace App\Http\Controllers;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Services\AcceptProposal;
use App\Services\CancelOrder;
use App\Services\Feasibility;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** "Comenzile mele": the logged-in customer's own orders (D-018, contract C-007). */
class MyOrdersController extends Controller
{
    private const ERROR_CODES = ['required' => 'required', 'string' => 'invalid', 'date_format' => 'invalid'];

    /** Addresses and phone numbers: never kept by a shared computer's browser. */
    private const NOT_STORED = ['Cache-Control' => 'private, no-store'];

    public function index(Request $request, Feasibility $feasibility): JsonResponse
    {
        [$finished, $next] = $request->user()->orders()
            ->with($this->items())
            ->orderBy('fulfilment_date')->orderBy('id')->get()
            ->partition(fn (Order $order) => $order->isFinished($this->collectUntil($order, $feasibility)));

        // The nearest order first, then the finished ones from the newest.
        return response()->json([
            'orders' => $next->concat($finished->reverse())->map(fn (Order $order) => $this->present($order, $feasibility))->values(),
        ], 200, self::NOT_STORED);
    }

    /** One order, to be changed: its lines with their ids and products too. */
    public function show(Request $request, int $id, Feasibility $feasibility): JsonResponse
    {
        $order = $request->user()->orders()->with($this->items())->findOrFail($id);
        $presented = $this->present($order, $feasibility);
        $lines = $order->items->map(fn (OrderItem $item, int $i) => $item->only(['id', 'product_id']) + $presented['items'][$i]);

        return response()->json(['items' => $lines] + $presented, 200, self::NOT_STORED);
    }

    public function cancel(Request $request, int $id, CancelOrder $orders, Feasibility $feasibility): JsonResponse
    {
        $order = $orders->cancel($request->user(), $id);

        return $order === null
            ? response()->json(['message' => 'too_late'], 409)
            : response()->json($this->present($order->load($this->items()), $feasibility), 200, self::NOT_STORED);
    }

    /** The customer accepts the proposed day, the one they saw (D-024). */
    public function accept(Request $request, int $id, AcceptProposal $proposals, Feasibility $feasibility): JsonResponse
    {
        // Before the field is checked: nothing is said about someone else's order.
        $request->user()->orders()->findOrFail($id);
        $date = $request->validate(['date' => ['bail', 'required', 'string', 'date_format:Y-m-d']], self::ERROR_CODES)['date'];
        $order = $proposals->accept($request->user(), $id, $date);

        return response()->json($this->present($order->load($this->items()), $feasibility), 200, self::NOT_STORED);
    }

    /** What an order is shown with: its products, as they were added, and the day proposed for it. */
    private function items(): array
    {
        return ['items' => fn ($items) => $items->orderBy('id'), 'items.product', 'latestProposal'];
    }

    /** The last day a pickup nobody came for on its day can be collected (D-020); null for any other order. */
    private function collectUntil(Order $order, Feasibility $feasibility): ?string
    {
        $missed = $order->fulfilment === Fulfilment::Pickup && in_array($order->status, Order::TO_PICK_UP, true) && $order->fulfilment_date->lt(today());

        return $missed ? $feasibility->nextOpenDay($order->fulfilment_date->toDateString()) : null;
    }

    private function present(Order $order, Feasibility $feasibility): array
    {
        $date = $order->fulfilment_date->toDateString();
        $collectUntil = $this->collectUntil($order, $feasibility);
        $finished = $order->isFinished($collectUntil);
        $today = today()->toDateString();
        $proposal = $order->latestProposal;
        $original = $proposal?->original_date->toDateString();

        return [
            'id' => $order->id,
            'status' => $order->status->value,
            'fulfilment' => $order->fulfilment->value,
            'fulfilment_date' => $date,
            ...$feasibility->hours($date, $order->fulfilment),
            // A failed delivery can be picked up that day, in shop hours (D-017).
            'pickup_until' => $feasibility->hours($date, Fulfilment::Pickup)['to'],
            'address' => $order->address,
            'phone' => $order->phone,
            'recipient_name' => $order->recipient_name,
            'estimate' => $order->estimate,
            'finished' => $finished,
            'can_change' => $order->canChange(),
            'change_until' => $order->changeUntil()->toDateString(),
            // Not collected on its day, and still waiting.
            ...($collectUntil !== null && ! $finished ? ['collect' => [
                'date' => $collectUntil,
                'until' => $feasibility->hours($collectUntil, Fulfilment::Pickup)['to'],
                'today' => $collectUntil === $today,
            ]] : []),
            // The day it was for; "fulfilment_date" is the one proposed instead.
            ...($order->status === OrderStatus::WaitingForCustomer && $proposal !== null
                ? ['proposal' => ['date' => $original, ...$feasibility->hours($original, $order->fulfilment), 'reason' => $proposal->reason]] : []),
            ...($order->status === OrderStatus::Cancelled && $proposal?->status === 'declined' && $proposal->answered_at === null ? ['unanswered' => true] : []),
            // It was to be delivered, but nobody could (Q-023).
            ...($order->pickup_instead ? ['pickup_instead' => true] : []),
            'items' => $order->items->map(fn (OrderItem $item) => [
                'name' => $item->product->name,
                'weight_g' => $item->weight_g,
                'boxes' => $item->boxes,
                'pieces' => $item->pieces,
                'message' => $item->message,
                'figurines' => $item->figurines,
                'notes' => $item->notes,
                'photo' => $item->reference_photo_path !== null,
                'estimate' => $item->estimate,
            ]),
        ];
    }
}
