<?php

namespace Database\Seeders;

use App\Models\Category;
use Illuminate\Database\Seeder;

/**
 * The categories with their default daily limit; tarts and eclairs share the one of prăjituri (D-009). Safe to re-run: the deploy seeds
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
            'saratele' => ['unit' => 'box', 'default_capacity' => 50],
            // Single pieces, all products together (plan 20b).
            'bucata' => ['unit' => 'piece', 'default_capacity' => 300],
        ];

        $position = 1;
        foreach ($categories as $key => $values) {
            $shared = in_array($key, ['tarte', 'eclere'], true) ? Category::query()->where('key', 'prajituri')->value('id') : null;
            Category::query()->firstOrCreate(['key' => $key], $values + ['position' => $position++, 'capacity_category_id' => $shared]);
        }
    }
}
