<?php

namespace App\Http\Controllers;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Services\Feasibility;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The production board (contract C-008): what is made today and tomorrow, with a checklist per product. The kitchen
 * gets an order's number and zone, never the customer's name, email, phone or address.
 */
class ProductionController extends Controller
{
    /** The parts of a product that are ticked, and when each was. */
    private const PARTS = ['product' => 'produced_at', 'message' => 'message_done_at', 'figurines' => 'figurines_done_at'];

    private const ERROR_CODES = ['required' => 'required', 'string' => 'invalid', 'boolean' => 'invalid', 'in' => 'invalid'];

    /** What the kitchen makes a product from: when any of it changes, it is another version. */
    private const MADE_FROM = ['product_id', 'weight_g', 'boxes', 'pieces', 'message', 'figurines', 'notes', 'reference_photo_path'];

    public function index(Feasibility $feasibility): JsonResponse
    {
        $orders = $this->onTheBoard(Order::query())
            ->with(['items' => fn ($items) => $items->orderBy('id'), 'items.product.category', 'geocode.zone'])
            ->orderBy('id')->get()
            ->groupBy(fn (Order $order) => $order->production_date->toDateString());

        return response()->json(['days' => array_map(function (string $date) use ($orders, $feasibility) {
            return [
                'date' => $date,
                'fulfilment_date' => today()->parse($date)->addDay()->toDateString(),
                'capacity' => collect($feasibility->usage($date))->map(fn (array $usage, string $key) => ['category' => $key] + $usage)->values(),
                // By the hour it leaves or is picked up, then in the order placed (the sort keeps equal ones as they are).
                'orders' => $orders->get($date, collect())->map(fn (Order $order) => $this->present($order, $feasibility))->sortBy('from')->values(),
            ];
        }, $this->dates())]);
    }

    /**
     * Ticks or unticks one part of a product on the board; the same tick again changes nothing. A product its customer
     * changed after the board was loaded is refused: the tick was meant for what it was before.
     */
    public function tick(Request $request, int $id): JsonResponse
    {
        return DB::transaction(fn () => $this->tickHeld($request, $id));
    }

    private function tickHeld(Request $request, int $id): JsonResponse
    {
        // Held first, its order looked at after: a change under way (ChangeOrder) is then seen whole.
        $item = OrderItem::query()->lockForUpdate()->findOrFail($id);
        abort_unless($this->onTheBoard(Order::query()->whereKey($item->order_id))->exists(), 404);
        // Optional: a board opened before versions were sent still works.
        $seen = $request->input('version');
        if (is_string($seen) && $seen !== $this->version($item)) {
            return response()->json(['message' => 'changed'], 409);
        }
        $parts = array_keys(array_filter([
            'product' => true,
            'message' => $item->message !== null,
            'figurines' => $item->figurines,
        ]));
        $data = $request->validate([
            'part' => ['bail', 'required', 'string', Rule::in($parts)],
            'done' => ['bail', 'required', 'boolean'],
            'version' => ['bail', 'nullable', 'string'],
        ], self::ERROR_CODES);

        $column = self::PARTS[$data['part']];
        $item->forceFill([$column => $request->boolean('done') ? ($item->$column ?? now()) : null])->save();

        return response()->json(['id' => $item->id, 'done' => $this->done($item)]);
    }

    /** A customer's reference photo, for the staff only (D-028, D-037): never kept by a browser or a proxy. */
    public function photo(int $id): StreamedResponse
    {
        $path = OrderItem::query()->findOrFail($id)->reference_photo_path;
        abort_if($path === null || ! Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, ['Cache-Control' => 'private, no-store']);
    }

    /** @return list<string> the production days shown, in Romanian time (D-029) */
    private function dates(): array
    {
        return [today()->toDateString(), today()->addDay()->toDateString()];
    }

    /** One whose customer has not accepted its day yet is not to be made (D-020). */
    private function onTheBoard(Builder $orders): Builder
    {
        return $orders->whereIn('production_date', $this->dates())->whereNotIn('status', [OrderStatus::Cancelled, OrderStatus::WaitingForCustomer]);
    }

    private function present(Order $order, Feasibility $feasibility): array
    {
        return [
            'id' => $order->id,
            'fulfilment' => $order->fulfilment->value,
            ...$feasibility->hours($order->fulfilment_date->toDateString(), $order->fulfilment),
            'zone' => $order->geocode?->zone?->name,
            'items' => $order->items->map(fn (OrderItem $item) => [
                'id' => $item->id,
                'category' => $item->product->category->key,
                'name' => $item->product->name,
                'weight_g' => $item->weight_g,
                'boxes' => $item->boxes,
                'pieces' => $item->pieces,
                'message' => $item->message,
                'figurines' => $item->figurines,
                'notes' => $item->notes,
                'photo_url' => $item->reference_photo_path === null ? null : "/api/production/items/{$item->id}/photo",
                'version' => $this->version($item),
                'done' => $this->done($item),
            ]),
        ];
    }

    private function version(OrderItem $item): string
    {
        return hash('xxh128', json_encode($item->only(self::MADE_FROM)));
    }

    /** @return array<string, bool> */
    private function done(OrderItem $item): array
    {
        return array_map(fn (string $column) => $item->$column !== null, self::PARTS);
    }
}
