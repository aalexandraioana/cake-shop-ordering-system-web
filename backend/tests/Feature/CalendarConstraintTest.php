<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** calendar_days and day_capacities (D-008, D-009). */
class CalendarConstraintTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    private function day(string $date): void
    {
        DB::table('calendar_days')->insert(['date' => $date]);
    }

    public function test_a_day_is_a_normal_open_day_unless_marked(): void
    {
        $this->day('2027-03-07');

        $row = DB::table('calendar_days')->where('date', '2027-03-07')->first();
        $this->assertFalse((bool) $row->is_busy);
        $this->assertFalse((bool) $row->is_closed);
        $this->assertFalse((bool) $row->is_no_delivery);
    }

    public function test_a_date_appears_once(): void
    {
        $this->day('2027-03-07');

        $this->assertRejected(fn () => $this->day('2027-03-07'), self::UNIQUE_VIOLATION, 'the same date twice');
    }

    public function test_a_capacity_is_not_negative_and_set_once_per_date_and_category(): void
    {
        $this->day('2027-03-07');
        $category = $this->cakeCategory()->id;
        $row = fn (int $capacity) => DB::table('day_capacities')->insert(['date' => '2027-03-07', 'category_id' => $category, 'capacity' => $capacity]);

        $this->assertRejected(fn () => $row(-1), self::CHECK_VIOLATION, 'a negative capacity');
        $row(40);
        $this->assertRejected(fn () => $row(30), self::UNIQUE_VIOLATION, 'a second capacity for the same date and category');
    }

    public function test_a_category_default_capacity_is_not_negative(): void
    {
        $this->assertRejected(
            fn () => DB::table('categories')->insert(['key' => 'tarte', 'unit' => 'box', 'default_capacity' => -5]),
            self::CHECK_VIOLATION, 'a negative default capacity');
    }

    public function test_a_category_is_one_of_the_four_with_its_unit(): void
    {
        $this->assertRejected(fn () => DB::table('categories')->insert(['key' => 'candy_bar', 'unit' => 'box', 'default_capacity' => 5]),
            self::CHECK_VIOLATION, 'category "candy_bar" (D-010)');
        $this->assertRejected(fn () => DB::table('categories')->insert(['key' => 'eclere', 'unit' => 'kg', 'default_capacity' => 5]),
            self::CHECK_VIOLATION, 'unit "kg"');
    }
}
