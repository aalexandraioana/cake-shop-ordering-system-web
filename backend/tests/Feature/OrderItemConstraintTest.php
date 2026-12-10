<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** order_items: a cake by weight (D-012), a box product by number of boxes, never both. */
class OrderItemConstraintTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    private function insertItem(array $over): void
    {
        DB::table('order_items')->insert($this->itemRow($over));
    }

    public function test_an_item_has_either_a_weight_or_boxes_never_both_or_neither(): void
    {
        $this->assertRejected(fn () => $this->insertItem(['weight_g' => 2000, 'boxes' => 2]), self::CHECK_VIOLATION, 'a weight and boxes');
        $this->assertRejected(fn () => $this->insertItem(['weight_g' => null, 'boxes' => null]), self::CHECK_VIOLATION, 'neither a weight nor boxes');
    }

    public function test_a_cake_weighs_1500_to_4000_g_in_steps_of_100(): void
    {
        foreach ([1400, 4100, 2050] as $grams) {
            $this->assertRejected(fn () => $this->insertItem(['weight_g' => $grams]), self::CHECK_VIOLATION, "{$grams} g");
        }

        foreach ([1500, 2300, 4000] as $grams) {
            $this->insertItem(['weight_g' => $grams]);
        }
        $this->assertSame(3, DB::table('order_items')->count());
    }

    public function test_a_box_item_has_at_least_one_box(): void
    {
        $this->assertRejected(fn () => $this->insertItem(['weight_g' => null, 'boxes' => 0]), self::CHECK_VIOLATION, '0 boxes');

        $this->insertItem(['weight_g' => null, 'boxes' => 3, 'units' => 3]);
        $this->assertSame(1, DB::table('order_items')->count());
    }

    public function test_it_refuses_zero_units_and_a_price_of_zero(): void
    {
        $this->assertRejected(fn () => $this->insertItem(['units' => 0]), self::CHECK_VIOLATION, '0 units');
        $this->assertRejected(fn () => $this->insertItem(['price_per_100g' => '0.00']), self::CHECK_VIOLATION, 'a price of 0');
    }

    public function test_units_follow_the_item_a_cake_is_one_and_n_boxes_are_n(): void
    {
        // D-009: capacity is counted from units, so the database ties them to the item.
        $this->assertRejected(fn () => $this->insertItem(['weight_g' => 2300, 'units' => 3]), self::CHECK_VIOLATION, 'a cake counted as 3 units');
        $this->assertRejected(fn () => $this->insertItem(['weight_g' => null, 'boxes' => 10, 'units' => 1]), self::CHECK_VIOLATION, '10 boxes counted as 1 unit');

        $this->insertItem(['weight_g' => 4000, 'units' => 1]);
        $this->insertItem(['weight_g' => null, 'boxes' => 10, 'units' => 10]);
        $this->assertSame(2, DB::table('order_items')->count());
    }

    public function test_prices_keep_their_decimals_in_lei(): void
    {
        $this->insertItem(['price_per_100g' => '12.55', 'estimate' => '288.65']);

        $row = DB::table('order_items')->first();
        $this->assertSame('12.55', (string) $row->price_per_100g);
        $this->assertSame('288.65', (string) $row->estimate);
    }

    public function test_deleting_an_order_deletes_its_items(): void
    {
        $this->insertItem([]);
        DB::table('orders')->delete();

        $this->assertSame(0, DB::table('order_items')->count());
    }
}
