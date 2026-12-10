<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->string('key', 20)->unique();
            $table->string('unit', 10);
            // Units per production day when the owner has not set the day (D-009).
            $table->integer('default_capacity');
            $table->smallInteger('position')->default(0);
            $table->timestamps();
        });

        // The four categories of D-010; their names are UI text (ro.ts, en.ts).
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_key_check
            CHECK (key IN ('cake', 'prajituri', 'tarte', 'eclere'))");
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_unit_check CHECK (unit IN ('cake', 'box'))");
        DB::statement('ALTER TABLE categories ADD CONSTRAINT categories_default_capacity_check CHECK (default_capacity >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('categories');
    }
};
