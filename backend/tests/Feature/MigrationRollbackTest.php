<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Every migration can be rolled back and run again. No RefreshDatabase: this test changes the schema,
 * and leaves it fully migrated for the tests after it.
 */
class MigrationRollbackTest extends TestCase
{
    private const TABLES = ['users', 'categories', 'products', 'shop_settings', 'calendar_days', 'day_capacities',
        'delivery_zones', 'geocodes', 'orders', 'order_items', 'reschedule_proposals', 'routes', 'route_stops'];

    public function test_every_migration_rolls_back_cleanly_and_migrates_again(): void
    {
        $this->assertSame(0, Artisan::call('migrate'));

        $this->assertSame(0, Artisan::call('migrate:reset'), Artisan::output());
        foreach (self::TABLES as $table) {
            $this->assertFalse(Schema::hasTable($table), "{$table} is still there after the rollback");
        }

        $this->assertSame(0, Artisan::call('migrate'), Artisan::output());
        foreach (self::TABLES as $table) {
            $this->assertTrue(Schema::hasTable($table), "{$table} is missing after migrating again");
        }
    }

    public function test_a_shop_that_already_has_its_categories_gets_the_shared_limit(): void
    {
        $migration = ['--path' => 'database/migrations/2026_12_21_100002_share_capacity_between_categories.php'];
        $this->assertSame(0, Artisan::call('migrate'));
        // The migrations after it go back too: each one sets the whole list of categories.
        $since = ['--path' => [$migration['--path'], 'database/migrations/2026_12_22_100001_add_single_pieces.php', 'database/migrations/2026_12_22_100002_tie_line_price_to_amount.php']];
        $this->assertSame(0, Artisan::call('migrate:rollback', $since), Artisan::output());
        try {
            foreach (['cake' => 'cake', 'prajituri' => 'box', 'tarte' => 'box', 'eclere' => 'box'] as $key => $unit) {
                DB::table('categories')->insert(['key' => $key, 'unit' => $unit, 'default_capacity' => 50]);
            }
            $this->assertSame(0, Artisan::call('migrate', $migration), Artisan::output());

            $boxes = DB::table('categories')->where('key', 'prajituri')->value('id');
            $this->assertEquals(['cake' => null, 'prajituri' => null, 'tarte' => $boxes, 'eclere' => $boxes],
                DB::table('categories')->pluck('capacity_category_id', 'key')->all());
        } finally {
            Artisan::call('migrate');
            DB::table('categories')->delete();
        }
    }
}
