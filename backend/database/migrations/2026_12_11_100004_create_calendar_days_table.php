<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A row only for a day the owner marked or that has orders; also the row an order locks
        // for its date while capacity is checked (D-009). A plain date, no time or zone (D-029).
        Schema::create('calendar_days', function (Blueprint $table) {
            $table->date('date')->primary();
            $table->boolean('is_busy')->default(false);
            $table->boolean('is_closed')->default(false);
            $table->boolean('is_no_delivery')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calendar_days');
    }
};
