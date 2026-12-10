<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The geocoding cache: an address is looked up once (D-007).
        Schema::create('geocodes', function (Blueprint $table) {
            $table->id();
            // The address as typed, normalised (lower case, single spaces).
            $table->string('query')->unique();
            $table->decimal('lat', 9, 6);
            $table->decimal('lng', 9, 6);
            $table->string('label')->nullable();
            // Null: outside every delivery zone.
            $table->foreignId('zone_id')->nullable()->constrained('delivery_zones')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('geocodes');
    }
};
