<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Artisan;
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
}
