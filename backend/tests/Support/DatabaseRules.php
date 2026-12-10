<?php

namespace Tests\Support;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

/**
 * Helpers for tests that prove the database itself refuses bad rows (CHECK, UNIQUE),
 * in the style of UserRoleConstraintTest.
 */
trait DatabaseRules
{
    /** SQLSTATE codes from PostgreSQL. */
    protected const CHECK_VIOLATION = '23514';

    protected const UNIQUE_VIOLATION = '23505';

    protected function assertRejected(callable $insert, string $code, string $what): void
    {
        try {
            DB::transaction(fn () => $insert());
            $this->fail("the database accepted {$what}");
        } catch (QueryException $e) {
            $this->assertSame($code, $e->getCode(), "expected SQLSTATE {$code} for {$what}");
        }
    }

    /** A valid orders row (a pickup on 15 December 2026); $over replaces columns. */
    protected function orderRow(array $over = []): array
    {
        return array_merge([
            'user_id' => User::factory()->create()->id,
            'status' => 'confirmed',
            'fulfilment' => 'pickup',
            'fulfilment_date' => '2026-12-15',
            'production_date' => '2026-12-14',
            'address' => null,
            'phone' => '0700000000',
            'estimate' => '287.50',
        ], $over);
    }

    protected function insertOrder(array $over = []): int
    {
        return DB::table('orders')->insertGetId($this->orderRow($over));
    }

    /** A valid order_items row: a 2.3 kg cake; $over replaces columns. */
    protected function itemRow(array $over = []): array
    {
        return array_merge([
            'order_id' => $this->insertOrder(),
            'product_id' => Product::factory()->create()->id,
            'weight_g' => 2300,
            'boxes' => null,
            'price_per_100g' => '12.50',
            'extras' => '0.00',
            'estimate' => '287.50',
            'units' => 1,
        ], $over);
    }

    protected function cakeCategory(): Category
    {
        return Category::query()->firstOrCreate(['key' => 'cake'], ['unit' => 'cake', 'default_capacity' => 20]);
    }
}
