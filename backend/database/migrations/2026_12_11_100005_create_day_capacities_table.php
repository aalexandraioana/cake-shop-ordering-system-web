<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The owner's capacity for one category on one production day, instead of the default (D-009).
        // "At most double the default" needs the category's default, so the app checks it (plan 12).
        Schema::create('day_capacities', function (Blueprint $table) {
            $table->id();
            $table->date('date');
            $table->foreign('date')->references('date')->on('calendar_days')->cascadeOnDelete();
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            $table->integer('capacity');
            $table->timestamps();
            $table->unique(['date', 'category_id']);
        });

        DB::statement('ALTER TABLE day_capacities ADD CONSTRAINT day_capacities_capacity_check CHECK (capacity >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('day_capacities');
    }
};
