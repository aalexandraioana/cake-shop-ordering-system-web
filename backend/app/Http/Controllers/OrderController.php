<?php

namespace App\Http\Controllers;

use App\Enums\Fulfilment;
use App\Exceptions\AddressLookupFailed;
use App\Exceptions\InvalidOrderItem;
use App\Exceptions\OrderNotFeasible;
use App\Models\Order;
use App\Services\ChangeOrder;
use App\Services\Feasibility;
use App\Services\OrderPricing;
use App\Services\PlaceOrder;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** A customer's order: the preview (estimate and dates), placing it and changing it (contract C-007). */
class OrderController extends Controller
{
    private const MAX_ITEMS = 20;

    /** Codes, not sentences: the SPA shows its own text in RO or EN (D-005). */
    private const ERROR_CODES = [
        'required' => 'required',
        'required_if' => 'required',
        'array' => 'invalid',
        'list' => 'invalid',
        'string' => 'invalid',
        'integer' => 'invalid',
        'boolean' => 'invalid',
        'uuid' => 'invalid',
        'in' => 'invalid',
        'date_format' => 'invalid',
        'Illuminate\Validation\Rules\Enum' => 'invalid',
        'max' => 'max',
        'phone.regex' => 'phone',
        // "uploaded" fails when the file is over PHP's own limit, 2 MB as well.
        'photos.*.uploaded' => 'photo_size',
        'photos.*.max' => 'photo_size',
        'photos.*.file' => 'photo_type',
        'photos.*.mimetypes' => 'photo_type',
    ];

    /** OrderPricing's refusals, as the item's field they are about; every other one: the product is not on sale. */
    private const FIELD_BY_CODE = ['cake_weight' => 'weight_g', 'box_count' => 'boxes', 'box_options' => 'boxes', 'piece_count' => 'pieces', 'piece_options' => 'pieces', 'item_id' => 'id'];

    /** A line of an order being changed: the line it is, and what happens to its photo. */
    private const CHANGE_RULES = [
        'items.*.id' => ['bail', 'nullable', 'integer'],
        'items.*.photo' => ['bail', 'nullable', 'in:keep,new'],
    ];

    /** What the order would cost and the days it can be made for; nothing is stored. */
    public function preview(Request $request, OrderPricing $pricing, ChangeOrder $changes, Feasibility $feasibility): JsonResponse
    {
        $data = $request->validate($this->rulesFor($request, $this->orderRules() + self::CHANGE_RULES + [
            'order_id' => ['bail', 'nullable', 'integer'],
            // Read only to see whether a line of the order is changed.
            'items.*.message' => ['bail', 'nullable', 'string'],
            'items.*.notes' => ['bail', 'nullable', 'string'],
        ]), self::ERROR_CODES);
        $order = isset($data['order_id']) ? $request->user()->orders()->with('items')->findOrFail($data['order_id']) : null;
        if ($order?->canChange() === false) {
            return $this->tooLate();
        }

        try {
            $priced = $order === null ? $pricing->orderEstimate($data['items']) : $changes->quote($order, $data['items']);
        } catch (InvalidOrderItem $e) {
            throw $this->itemError($e);
        }

        $fulfilment = Fulfilment::from($data['fulfilment']);
        $days = $feasibility->days($fulfilment, $priced['units'], $order?->id);
        if ($order !== null && ! $priced['changed'] && $fulfilment === $order->fulfilment) {
            // Its own day stays possible while nothing that is checked again has changed (D-008).
            $own = $order->fulfilment_date->toDateString();
            $days = array_map(fn (array $day) => $day['date'] === $own ? ['reason' => null] + $day : $day, $days);
        }

        return response()->json([
            'items' => array_map(fn (array $values) => [
                'price_per_100g' => $values['price_per_100g'] ?? null,
                'price_per_piece' => $values['price_per_piece'] ?? null,
                'extras' => $values['extras'],
                'estimate' => $values['estimate'],
            ], $priced['items']),
            'estimate' => $priced['estimate'],
            'days' => $days,
        ]);
    }

    public function store(Request $request, PlaceOrder $orders, Feasibility $feasibility): JsonResponse
    {
        $data = $this->sent($request, ['request_id' => ['bail', 'required', 'string', 'uuid']]);

        return $this->saved(fn () => $orders->place($request->user(), $data, $data['items'], $data['photos'] ?? []), $feasibility);
    }

    /** Changes an order until midnight before its production day (D-008, D-018); sent again, it gives the same order. */
    public function update(Request $request, int $id, ChangeOrder $changes, Feasibility $feasibility): JsonResponse
    {
        // Before the fields are checked: nothing is said about someone else's order.
        $request->user()->orders()->findOrFail($id);
        $data = $this->sent($request, self::CHANGE_RULES);
        foreach ($data['items'] as $index => $item) {
            // Else the old photo would go with none in its place.
            if (($item['photo'] ?? null) === 'new' && ! isset($data['photos'][$index])) {
                throw ValidationException::withMessages(["photos.$index" => ['required']]);
            }
        }

        return $this->saved(fn () => $changes->change($request->user(), $id, $data, $data['items'], $data['photos'] ?? []), $feasibility);
    }

    /** The checked fields of an order that was sent, to be placed or changed. */
    private function sent(Request $request, array $more): array
    {
        // Multipart, for the photos: the order itself is one JSON field, so numbers stay numbers.
        $sent = $request->input('order');
        $sent = is_string($sent) ? json_decode($sent, true) : null;
        $sent = is_array($sent) ? $sent : [];
        // As Laravel does for a request's own fields: trimmed, and an empty text is no text.
        array_walk_recursive($sent, function (mixed &$value) {
            $value = is_string($value) && trim($value) === '' ? null : (is_string($value) ? trim($value) : $value);
        });
        $request->replace(['photos' => $request->file('photos') ?? []] + $sent);

        return $request->validate($this->rulesFor($request, $this->orderRules() + $more + [
            'fulfilment_date' => ['bail', 'required', 'string', 'date_format:Y-m-d'],
            'address' => ['bail', 'exclude_unless:fulfilment,delivery', 'required', 'string', 'max:255'],
            // Foreign numbers too: 10 to 15 digits, spaces and a leading +.
            'phone' => ['bail', 'required', 'string', 'max:30', 'regex:/\A\s*\+?(?:\s*\d){10,15}\s*\z/'],
            'recipient_name' => ['bail', 'nullable', 'string', 'max:120'],
            'items.*.message' => ['bail', 'nullable', 'string', 'max:100'], // Q-027: a technical limit for now
            'items.*.notes' => ['bail', 'nullable', 'string', 'max:1000'],
            'photos' => ['array'],
            // The browser has already shrunk the photo; the type is read from the content, never from the name (D-037).
            'photos.*' => ['bail', $this->forACake($request), 'file', 'mimetypes:image/jpeg,image/png,image/webp', 'max:2048'],
        ]), self::ERROR_CODES);
    }

    /** @param  Closure(): ?Order  $save  null when it is too late to change the order */
    private function saved(Closure $save, Feasibility $feasibility): JsonResponse
    {
        try {
            $order = $save();
        } catch (InvalidOrderItem $e) {
            throw $this->itemError($e);
        } catch (AddressLookupFailed $e) {
            if ($e->reason === AddressLookupFailed::UNAVAILABLE) {
                return response()->json(['message' => $e->reason], 503);
            }
            throw ValidationException::withMessages(['address' => [$e->reason]]);
        } catch (OrderNotFeasible $e) {
            return response()->json([
                'message' => 'not_feasible',
                'errors' => ['fulfilment_date' => [$e->reason]],
                'categories' => $e->categories,
                'alternatives' => $e->alternatives,
            ], 422);
        }

        return $order === null ? $this->tooLate() : response()->json($this->present($order, $feasibility), $order->wasRecentlyCreated ? 201 : 200);
    }

    private function tooLate(): JsonResponse
    {
        return response()->json(['message' => 'too_late'], 409);
    }

    /** The fields the preview and the order share. The limits are technical, not the shop's. */
    private function orderRules(): array
    {
        return [
            'fulfilment' => ['bail', 'required', Rule::enum(Fulfilment::class)],
            'items' => ['bail', 'required', 'array', 'list', 'max:'.self::MAX_ITEMS],
            'items.*.product_id' => ['bail', 'required', 'integer'],
            'items.*.weight_g' => ['bail', 'nullable', 'integer'],
            'items.*.boxes' => ['bail', 'nullable', 'integer', 'max:1000'],
            'items.*.pieces' => ['bail', 'nullable', 'integer', 'max:1000'],
            'items.*.figurines' => ['bail', 'nullable', 'boolean'],
        ];
    }

    /** Without the rules of each item when the list is too long: Laravel would still check every one, for seconds. */
    private function rulesFor(Request $request, array $rules): array
    {
        $items = $request->input('items');

        return is_array($items) && count($items) > self::MAX_ITEMS
            ? array_filter($rules, fn (string $field) => ! str_starts_with($field, 'items.'), ARRAY_FILTER_USE_KEY)
            : $rules;
    }

    /** A photo belongs to a cake of this order: its key is the cake's position in "items" (D-010). */
    private function forACake(Request $request): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($request) {
            // The key itself, not input('items.<key>…'), where "*" would mean any item.
            $item = ((array) $request->input('items'))[substr($attribute, strlen('photos.'))] ?? null;
            if (! is_array($item) || ! isset($item['weight_g'])) {
                $fail('photo_item');
            }
        };
    }

    private function itemError(InvalidOrderItem $e): ValidationException
    {
        $field = self::FIELD_BY_CODE[$e->getMessage()] ?? null;

        return ValidationException::withMessages(["items.{$e->index}.".($field ?? 'product_id') => [$field === null ? 'unavailable' : $e->getMessage()]]);
    }

    private function present(Order $order, Feasibility $feasibility): array
    {
        $date = $order->fulfilment_date->toDateString();

        return [
            'id' => $order->id,
            'status' => $order->status->value,
            'fulfilment' => $order->fulfilment->value,
            'fulfilment_date' => $date,
            ...$feasibility->hours($date, $order->fulfilment),
            'address' => $order->address,
            'estimate' => $order->estimate,
        ];
    }
}
