<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('route_stops', function (Blueprint $table) {
            $table->id();
            $table->foreignId('route_id')->constrained()->cascadeOnDelete();
            $table->foreignId('order_id')->unique()->constrained()->restrictOnDelete();
            $table->smallInteger('position');
            $table->timestamp('eta')->nullable();
            $table->timestamp('delivered_at')->nullable();
            // The photo at delivery (D-028: deleted 30 days later).
            $table->string('photo_path')->nullable();
            // "nu răspunde" or free text (D-017).
            $table->text('problem')->nullable();
            $table->timestamps();
            $table->unique(['route_id', 'position']);
        });

        DB::statement('ALTER TABLE route_stops ADD CONSTRAINT route_stops_position_check CHECK (position >= 1)');
    }

    public function down(): void
    {
        Schema::dropIfExists('route_stops');
    }
};
