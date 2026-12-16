<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            // The browser's one-time id: the same request sent again gives the same order, not a second one (C-007).
            $table->uuid('request_id')->nullable();
            $table->unique(['user_id', 'request_id']);
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'request_id']);
            $table->dropColumn('request_id');
        });
    }
};
