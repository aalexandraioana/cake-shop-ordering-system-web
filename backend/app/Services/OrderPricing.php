<?php

namespace App\Services;

use App\Enums\CategoryUnit;
use App\Exceptions\InvalidOrderItem;
use App\Models\OrderItem;
use App\Models\Product;
use InvalidArgumentException;

/**
 * The estimate of an order and of each of its items, computed on the server (AGENTS.md section 4). Money is counted in
 * integer bani, never in floats; the result is in lei with two decimals, like the database columns.
 */
class OrderPricing
{
    /** Figurines or a special design on a cake: 35 lei, once per cake (D-012, Q-022). */
    private const FIGURINES_BANI = 3500;

    /** Pieces of one line: the day's limit for all of them (D-009). */
    private const MOST_PIECES = 300;

    /**
     * A cake: price per 100 g × weight, 1.5–4 kg in 100 g steps, 1 unit (D-009, D-012).
     * A box: price per 100 g × the product's box weight × boxes, 1 unit a box (D-032).
     * A single piece: price per piece × pieces, 1 to 300, 1 unit a piece (D-009, plan 20b).
     *
     * @param  array<string, mixed>  $item  weight_g, boxes or pieces, message, figurines
     * @return array{price_per_100g?: string, price_per_piece?: string, extras: string, estimate: string, units: int}
     */
    public function itemEstimate(Product $product, array $item): array
    {
        if (! $product->active) {
            throw new InvalidArgumentException('product_inactive');
        }

        $weight = $item['weight_g'] ?? null;
        $boxes = $item['boxes'] ?? null;
        $pieces = $item['pieces'] ?? null;
        if ($product->category->unit === CategoryUnit::Piece) {
            return $this->piecesEstimate($product, $item);
        }
        if ($pieces !== null) {
            throw new InvalidArgumentException($product->category->unit === CategoryUnit::Cake ? 'cake_weight' : 'box_count');
        }
        $price = $this->bani($product->price_per_100g);

        if ($product->category->unit === CategoryUnit::Cake) {
            if ($boxes !== null || ! is_int($weight) || $weight < 1500 || $weight > 4000 || $weight % 100 !== 0) {
                throw new InvalidArgumentException('cake_weight');
            }
            $extras = empty($item['figurines']) ? 0 : self::FIGURINES_BANI;
            $base = $this->hundredths($price * $weight);
            $units = 1;
        } else {
            if ($weight !== null || ! is_int($boxes) || $boxes < 1) {
                throw new InvalidArgumentException('box_count');
            }
            // A box takes notes only (D-010).
            if (($item['message'] ?? '') !== '' || ! empty($item['figurines'])) {
                throw new InvalidArgumentException('box_options');
            }
            if ($product->box_weight_g === null) {
                throw new InvalidArgumentException('box_weight_missing');
            }
            $extras = 0;
            $base = $this->hundredths($price * $product->box_weight_g * $boxes);
            $units = $boxes;
        }

        return [
            'price_per_100g' => $this->lei($price),
            'extras' => $this->lei($extras),
            'estimate' => $this->lei($base + $extras),
            'units' => $units,
        ];
    }

    /** @return array{price_per_piece: string, extras: string, estimate: string, units: int} */
    private function piecesEstimate(Product $product, array $item): array
    {
        $pieces = $item['pieces'] ?? null;
        if (isset($item['weight_g']) || isset($item['boxes']) || ! is_int($pieces) || $pieces < 1 || $pieces > self::MOST_PIECES) {
            throw new InvalidArgumentException('piece_count');
        }
        // A piece takes notes only (D-010).
        if (($item['message'] ?? '') !== '' || ! empty($item['figurines'])) {
            throw new InvalidArgumentException('piece_options');
        }
        $price = $this->bani($product->price_per_piece);

        return ['price_per_piece' => $this->lei($price), 'extras' => $this->lei(0), 'estimate' => $this->lei($price * $pieces), 'units' => $pieces];
    }

    /**
     * Every item of an order, with the total and the capacity units per category (D-009).
     *
     * @param  list<array<string, mixed>>  $items  product_id and itemEstimate's fields
     * @param  array<int, OrderItem>  $kept  lines of an order left as they were, by position: they keep their price (D-018)
     * @return array{items: list<array<string, mixed>>, estimate: string, units: array<string, int>}
     *
     * @throws InvalidOrderItem
     */
    public function orderEstimate(array $items, array $kept = []): array
    {
        $products = Product::query()->with('category')->whereIn('id', array_column($items, 'product_id'))->get()->keyBy('id');
        $priced = [];
        $units = [];
        $total = 0;
        foreach (array_values($items) as $index => $item) {
            $product = $products->get($item['product_id'] ?? null);
            try {
                $values = isset($kept[$index])
                    ? $kept[$index]->only(['price_per_100g', 'price_per_piece', 'extras', 'estimate', 'units'])
                    : $this->itemEstimate($product ?? throw new InvalidArgumentException('product_missing'), $item);
            } catch (InvalidArgumentException $e) {
                throw new InvalidOrderItem($index, $e->getMessage());
            }
            $priced[] = $values;
            $units[$product->category->key] = ($units[$product->category->key] ?? 0) + $values['units'];
            $total += $this->bani($values['estimate']);
        }

        return ['items' => $priced, 'estimate' => $this->lei($total), 'units' => $units];
    }

    /** "12.50" (decimal:2 cast) → 1250 */
    public function bani(string $lei): int
    {
        [$whole, $fraction] = explode('.', $lei);

        return (int) $whole * 100 + (int) $fraction;
    }

    /** bani × grams → bani per 100 g, rounded half-up to the ban (D-034); amounts are never negative. */
    private function hundredths(int $baniTimesGrams): int
    {
        return intdiv($baniTimesGrams + 50, 100);
    }

    public function lei(int $bani): string
    {
        return sprintf('%d.%02d', intdiv($bani, 100), $bani % 100);
    }
}
