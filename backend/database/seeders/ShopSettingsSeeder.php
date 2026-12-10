<?php

namespace Database\Seeders;

use App\Models\ShopSetting;
use Illuminate\Database\Seeder;

/** The starting notice values, 2 days and 4 for busy days (D-008). Safe to re-run; never overwrites. */
class ShopSettingsSeeder extends Seeder
{
    public function run(): void
    {
        ShopSetting::query()->firstOrCreate(['id' => 1], ['notice_days' => 2, 'busy_notice_days' => 4]);
    }
}
