<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row: the values the owner sets for the whole shop.
        Schema::create('shop_settings', function (Blueprint $table) {
            $table->id();
            // Minimum days between placing an order and its fulfilment date (D-008).
            $table->smallInteger('notice_days');
            $table->smallInteger('busy_notice_days');
            $table->timestamps();
        });

        DB::statement('ALTER TABLE shop_settings ADD CONSTRAINT shop_settings_single_row_check CHECK (id = 1)');
        DB::statement('ALTER TABLE shop_settings ADD CONSTRAINT shop_settings_notice_check
            CHECK (notice_days >= 0 AND busy_notice_days >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('shop_settings');
    }
};
