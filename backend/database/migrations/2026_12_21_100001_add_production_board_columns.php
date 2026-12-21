<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            // The board ticks the message and the figurines on their own; produced_at is the product's tick.
            $table->timestamp('message_done_at')->nullable();
            $table->timestamp('figurines_done_at')->nullable();
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->timestamp('picked_up_at')->nullable();
            // What "Anulează" puts back, for the rest of the day (D-025).
            $table->string('status_before_pickup', 30)->nullable();
        });
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_status_before_pickup_check
            CHECK (status_before_pickup IN ('confirmed', 'in_production', 'ready_for_pickup', 'unfulfilled'))");
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn(['picked_up_at', 'status_before_pickup']);
        });
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn(['message_done_at', 'figurines_done_at']);
        });
    }
};
