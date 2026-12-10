<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;

/**
 * The four categories with their default daily capacity (D-009). Safe to re-run: the deploy seeds
 * every time (D-006), and a category that exists is left as the owner set it.
 */
class CategoriesSeeder extends Seeder
{
    public function run(): void
    {
        $categories = [
            'cake' => ['unit' => 'cake', 'default_capacity' => 20],
            'prajituri' => ['unit' => 'box', 'default_capacity' => 50],
            'tarte' => ['unit' => 'box', 'default_capacity' => 50],
            'eclere' => ['unit' => 'box', 'default_capacity' => 50],
        ];

        $position = 1;
        foreach ($categories as $key => $values) {
            Category::query()->firstOrCreate(['key' => $key], $values + ['position' => $position++]);
        }
    }
}
