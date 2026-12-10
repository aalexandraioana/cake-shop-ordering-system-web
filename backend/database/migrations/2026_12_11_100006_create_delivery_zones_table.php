<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The official boundaries of Sibiu, Șelimbăr and Cisnădie from OpenStreetMap (D-019), as
        // coordinate lists, no PostGIS (D-002). Filled in plan 3.
        Schema::create('delivery_zones', function (Blueprint $table) {
            $table->id();
            $table->string('name', 60)->unique();
            $table->bigInteger('osm_id')->nullable();
            // A multipolygon: a list of polygons, each a list of rings of [lng, lat] points.
            $table->jsonb('polygons');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_zones');
    }
};
