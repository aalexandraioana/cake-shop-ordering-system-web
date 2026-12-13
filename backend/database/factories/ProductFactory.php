<?php

namespace Database\Factories;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    /** A test cake; the real menu comes from the shop (Q-017). */
    public function definition(): array
    {
        return [
            'category_id' => fn () => Category::query()->firstOrCreate(['key' => 'cake'], ['unit' => 'cake', 'default_capacity' => 20])->id,
            'name' => 'Tort de test',
            'price_per_100g' => '12.50',
            'active' => true,
        ];
    }

    /** A test box of prăjituri, priced per 100 g of its weight (D-032); the real weights come from the shop (Q-017). */
    public function box(): static
    {
        return $this->state(fn () => [
            'category_id' => Category::query()->firstOrCreate(['key' => 'prajituri'], ['unit' => 'box', 'default_capacity' => 50])->id,
            'name' => 'Cutie de test',
            'box_weight_g' => 500,
        ]);
    }
}
