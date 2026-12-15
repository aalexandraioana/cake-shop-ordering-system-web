<?php

namespace App\Http\Controllers;

use App\Enums\CategoryUnit;
use App\Models\Product;
use App\Models\ShopSetting;
use App\Services\OrderPricing;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

/** The products on sale and the estimate of one item, for guests and customers (contract C-003). */
class CatalogController extends Controller
{
    /** OrderPricing's refusals, as the field they are about (codes, never sentences: D-005). */
    private const FIELD_BY_CODE = ['cake_weight' => 'weight_g', 'box_count' => 'boxes', 'box_options' => 'boxes'];

    public function index(): JsonResponse
    {
        $settings = ShopSetting::query()->sole();
        $products = $this->onSale()
            ->join('categories', 'categories.id', '=', 'products.category_id')
            ->orderBy('categories.position')
            ->orderBy('products.position')
            ->orderBy('products.id')
            ->select('products.*')
            ->with('category')
            ->get();

        return response()->json([
            'notice_days' => $settings->notice_days,
            'busy_notice_days' => $settings->busy_notice_days,
            'products' => $products->map(fn (Product $p) => [
                'id' => $p->id,
                'category' => $p->category->key,
                'unit' => $p->category->unit->value,
                'name' => $p->name,
                'description' => $p->description,
                'price_per_100g' => $p->price_per_100g,
                'box_weight_g' => $p->box_weight_g,
                'photo_url' => $p->photo_path === null ? null : Storage::disk('public')->url($p->photo_path),
            ]),
        ]);
    }

    /** The server's estimate of one configured item; nothing is stored (D-012, D-032). */
    public function estimate(Request $request, int $id, OrderPricing $pricing): JsonResponse
    {
        $product = $this->onSale()->with('category')->findOrFail($id);
        $item = [
            'weight_g' => $this->integer($request->query('weight_g')),
            'boxes' => $this->integer($request->query('boxes')),
            'figurines' => $request->boolean('figurines'),
        ];

        try {
            $estimate = $pricing->itemEstimate($product, $item);
        } catch (InvalidArgumentException $e) {
            $field = self::FIELD_BY_CODE[$e->getMessage()] ?? 'product';
            throw ValidationException::withMessages([$field => [$e->getMessage()]]);
        }

        return response()->json([
            'price_per_100g' => $estimate['price_per_100g'],
            'extras' => $estimate['extras'],
            'estimate' => $estimate['estimate'],
        ]);
    }

    /** Active products a customer can order: a box product needs its weight (D-032). */
    private function onSale(): Builder
    {
        return Product::query()
            ->where('products.active', true)
            ->where(fn (Builder $q) => $q
                ->whereNotNull('products.box_weight_g')
                ->orWhereHas('category', fn (Builder $c) => $c->where('unit', CategoryUnit::Cake->value)));
    }

    /** "2000" → 2000; absent → null; anything else stays as given, so OrderPricing refuses it. */
    private function integer(mixed $value): mixed
    {
        return is_string($value) && preg_match('/^\d{1,6}$/', $value) ? (int) $value : $value;
    }
}
