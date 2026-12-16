<?php

namespace App\Http\Controllers;

use App\Enums\Fulfilment;
use App\Exceptions\AddressLookupFailed;
use App\Exceptions\InvalidOrderItem;
use App\Exceptions\OrderNotFeasible;
use App\Models\Order;
use App\Services\Feasibility;
use App\Services\OrderPricing;
use App\Services\PlaceOrder;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** A customer's order: the preview (estimate and dates) and placing it (contract C-007). */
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
    private const FIELD_BY_CODE = ['cake_weight' => 'weight_g', 'box_count' => 'boxes', 'box_options' => 'boxes'];

    /** What the order would cost and the days it can be made for; nothing is stored. */
    public function preview(Request $request, OrderPricing $pricing, Feasibility $feasibility): JsonResponse
    {
        $data = $request->validate($this->rulesFor($request, $this->orderRules()), self::ERROR_CODES);

        try {
            $priced = $pricing->orderEstimate($data['items']);
        } catch (InvalidOrderItem $e) {
            throw $this->itemError($e);
        }

        return response()->json([
            'items' => array_map(fn (array $values) => [
                'price_per_100g' => $values['price_per_100g'],
                'extras' => $values['extras'],
                'estimate' => $values['estimate'],
            ], $priced['items']),
            'estimate' => $priced['estimate'],
            'days' => $feasibility->days(Fulfilment::from($data['fulfilment']), $priced['units']),
        ]);
    }

    public function store(Request $request, PlaceOrder $orders, Feasibility $feasibility): JsonResponse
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

        $data = $request->validate($this->rulesFor($request, $this->orderRules() + [
            'request_id' => ['bail', 'required', 'string', 'uuid'],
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

        try {
            $order = $orders->place($request->user(), $data, $data['items'], $data['photos'] ?? []);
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

        return response()->json($this->present($order, $feasibility), $order->wasRecentlyCreated ? 201 : 200);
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
