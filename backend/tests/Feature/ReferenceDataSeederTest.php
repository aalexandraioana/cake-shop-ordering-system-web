<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\ShopSetting;
use Database\Seeders\CategoriesSeeder;
use Database\Seeders\ShopSettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The deploy runs db:seed every time (D-006): the seed creates the defaults once and never overwrites them. */
class ReferenceDataSeederTest extends TestCase
{
    use RefreshDatabase;

    private function seedReferenceData(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
    }

    public function test_it_creates_the_categories_with_the_d009_limits(): void
    {
        $this->seedReferenceData();

        $this->assertSame(
            ['cake' => ['cake', 20], 'prajituri' => ['box', 50], 'tarte' => ['box', 50], 'eclere' => ['box', 50], 'saratele' => ['box', 50], 'bucata' => ['piece', 300]],
            Category::query()->orderBy('position')->get()
                ->mapWithKeys(fn (Category $c) => [$c->key => [$c->unit->value, $c->default_capacity]])->all(),
        );
        $boxes = Category::query()->where('key', 'prajituri')->value('id');
        $this->assertSame(
            ['cake' => null, 'prajituri' => null, 'tarte' => $boxes, 'eclere' => $boxes, 'saratele' => null, 'bucata' => null],
            Category::query()->orderBy('position')->pluck('capacity_category_id', 'key')->all(),
        );
    }

    public function test_it_creates_the_d008_notice_values(): void
    {
        $this->seedReferenceData();

        $settings = ShopSetting::query()->sole();
        $this->assertSame([2, 4], [$settings->notice_days, $settings->busy_notice_days]);
    }

    public function test_a_second_run_creates_nothing_and_keeps_the_owners_changes(): void
    {
        $this->seedReferenceData();
        Category::query()->where('key', 'cake')->update(['default_capacity' => 25]);
        ShopSetting::query()->update(['notice_days' => 3]);

        $this->seedReferenceData();

        $this->assertSame(6, Category::query()->count());
        $this->assertSame(1, ShopSetting::query()->count());
        $this->assertSame(25, Category::query()->where('key', 'cake')->value('default_capacity'));
        $this->assertSame(3, ShopSetting::query()->value('notice_days'));
    }
}
