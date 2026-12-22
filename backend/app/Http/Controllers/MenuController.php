<?php

namespace App\Http\Controllers;

use App\Enums\CategoryUnit;
use App\Models\Category;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * The owner's menu: every product, hidden ones too, with its price and photo (contract C-004). A product is
 * hidden, never deleted, because orders point at it, and its category is fixed, because capacity is counted
 * through it (D-038). Orders keep the price they were placed at (order_items.price_per_100g or price_per_piece).
 */
class MenuController extends Controller
{
    /** Codes, not sentences: the SPA shows its own text in RO or EN (D-005). */
    private const ERROR_CODES = [
        'required' => 'required',
        'string' => 'required',
        'boolean' => 'required',
        'max' => 'max',
        'category.in' => 'category',
        'category.missing' => 'fixed',
        'price_per_100g.regex' => 'price',
        'price_per_100g.not_regex' => 'price',
        'price_per_100g.prohibited' => 'price',
        'price_per_100g.string' => 'price',
        'price_per_piece.regex' => 'price',
        'price_per_piece.not_regex' => 'price',
        'price_per_piece.prohibited' => 'price',
        'price_per_piece.string' => 'price',
        'box_weight_g.regex' => 'box_weight',
        'box_weight_g.integer' => 'box_weight',
        'box_weight_g.between' => 'box_weight',
        'box_weight_g.prohibited' => 'box_weight',
        'box_weight_g.string' => 'box_weight',
        // "uploaded" fails when the file is over PHP's own limit, 2 MB as well.
        'photo.uploaded' => 'photo_size',
        'photo.max' => 'photo_size',
        'photo.file' => 'photo_type',
        'photo.mimetypes' => 'photo_type',
    ];

    public function index(): JsonResponse
    {
        $products = Product::query()->inMenuOrder()->get();

        return response()->json(['products' => $products->map($this->present(...))]);
    }

    public function store(Request $request): JsonResponse
    {
        $categories = Category::query()->get()->keyBy('key');
        $key = $request->validate([
            'category' => ['bail', 'required', 'string', 'in:'.$categories->keys()->implode(',')],
        ], self::ERROR_CODES)['category'];
        $category = $categories[$key];

        $product = $category->products()->create($this->fields($request, $category));

        return response()->json($this->present($product->load('category')), 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $product = Product::query()->with('category')->findOrFail($id);
        $request->validate(['category' => ['missing']], self::ERROR_CODES);

        $product->update($this->fields($request, $product->category));

        return response()->json($this->present($product));
    }

    /** The browser has already shrunk the photo; the type is read from the content, never from the name (D-039). */
    public function photo(Request $request, int $id): JsonResponse
    {
        $product = Product::query()->with('category')->findOrFail($id);
        $request->validate([
            'photo' => ['bail', 'required', 'file', 'mimetypes:image/jpeg,image/png,image/webp', 'max:2048'],
        ], self::ERROR_CODES);

        $old = $product->photo_path;
        // A random name with the extension of the content; a new name also means no browser shows the old photo.
        $path = $request->file('photo')->store('products', 'public');
        abort_if($path === false, 500, 'The photo could not be stored.');
        $product->update(['photo_path' => $path]);
        if ($old !== null) {
            Storage::disk('public')->delete($old);
        }

        return response()->json($this->present($product));
    }

    /**
     * The typed fields, checked. The limits are technical, not the shop's (D-038).
     *
     * @return array<string, mixed>
     */
    private function fields(Request $request, Category $category): array
    {
        // Lei as a string with a point, up to 9999.99, more than 0: per 100 g, or per piece for a single piece.
        $price = ['bail', 'required', 'regex:/\A\d{1,4}(\.\d{1,2})?\z/', 'not_regex:/\A0+(\.0+)?\z/'];
        $piece = $category->unit === CategoryUnit::Piece;
        $box = $category->unit === CategoryUnit::Box;
        // A field this kind of product must not have: null or left out. "prohibited" alone lets an empty list through.
        $none = ['nullable', 'prohibited', 'string'];
        $data = $request->validate([
            'name' => ['bail', 'required', 'string', 'max:120'],
            'description' => ['bail', 'nullable', 'string', 'max:1000'],
            'price_per_100g' => $piece ? $none : $price,
            'price_per_piece' => $piece ? $price : $none,
            // A box is priced by its weight (D-032); a cake has none. "integer" alone takes true for 1.
            'box_weight_g' => $box ? ['bail', 'required', 'regex:/\A\d+\z/', 'integer', 'between:1,100000'] : $none,
            'active' => ['bail', 'required', 'boolean'],
        ], self::ERROR_CODES);

        return [
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'price_per_100g' => $piece ? null : $data['price_per_100g'],
            'price_per_piece' => $piece ? $data['price_per_piece'] : null,
            'box_weight_g' => $box ? $data['box_weight_g'] : null,
            'active' => $data['active'],
        ];
    }

    private function present(Product $product): array
    {
        return $product->forCatalog() + ['active' => $product->active];
    }
}
