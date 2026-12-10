<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * PostgreSQL does not index a foreign key by itself. These are read on every capacity check
 * (order_items by order, plan 2) and on "Comenzile mele" (orders by customer).
 */
class LookupIndexTest extends TestCase
{
    use RefreshDatabase;

    private function indexedColumns(string $table): array
    {
        return collect(DB::select('select indexdef from pg_indexes where tablename = ?', [$table]))
            ->map(fn ($row) => preg_match('/\(([^)]*)\)/', $row->indexdef, $m) ? $m[1] : '')
            ->all();
    }

    public function test_order_items_are_indexed_by_order(): void
    {
        $this->assertContains('order_id', $this->indexedColumns('order_items'));
    }

    public function test_orders_are_indexed_by_customer(): void
    {
        $this->assertContains('user_id', $this->indexedColumns('orders'));
    }
}
