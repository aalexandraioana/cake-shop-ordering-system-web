<?php

namespace Database\Factories;

use App\Models\Category;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Category>
 */
class CategoryFactory extends Factory
{
    /** The cake category (D-009 default capacity); keys are unique, so tests reuse it. */
    public function definition(): array
    {
        return ['key' => 'cake', 'unit' => 'cake', 'default_capacity' => 20, 'position' => 1];
    }
}
