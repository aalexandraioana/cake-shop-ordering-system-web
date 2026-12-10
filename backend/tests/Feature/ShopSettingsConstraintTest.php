<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** The shop's settings are one row (D-008: the two notice values). */
class ShopSettingsConstraintTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    public function test_there_is_only_one_settings_row(): void
    {
        DB::table('shop_settings')->insert(['id' => 1, 'notice_days' => 2, 'busy_notice_days' => 4]);

        $this->assertRejected(fn () => DB::table('shop_settings')->insert(['id' => 2, 'notice_days' => 2, 'busy_notice_days' => 4]),
            self::CHECK_VIOLATION, 'a second settings row');
    }

    public function test_a_notice_is_not_negative(): void
    {
        $this->assertRejected(fn () => DB::table('shop_settings')->insert(['id' => 1, 'notice_days' => -1, 'busy_notice_days' => 4]),
            self::CHECK_VIOLATION, 'a negative notice');
        $this->assertRejected(fn () => DB::table('shop_settings')->insert(['id' => 1, 'notice_days' => 2, 'busy_notice_days' => -1]),
            self::CHECK_VIOLATION, 'a negative busy-day notice');
    }
}
