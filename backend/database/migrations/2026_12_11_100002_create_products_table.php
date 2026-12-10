<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            // A product is hidden (active = false), never deleted: orders keep pointing at it.
            $table->foreignId('category_id')->constrained()->restrictOnDelete();
            // Romanian only (D-030).
            $table->string('name', 120);
            $table->text('description')->nullable();
            // Lei per 100 g (D-012).
            $table->decimal('price_per_100g', 10, 2);
            // What a box weighs, for the estimate of a box product (Q-017).
            $table->integer('box_weight_g')->nullable();
            $table->string('photo_path')->nullable();
            $table->boolean('active')->default(true);
            $table->integer('position')->default(0);
            $table->timestamps();
        });

        DB::statement('ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (price_per_100g > 0)');
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_box_weight_check CHECK (box_weight_g IS NULL OR box_weight_g > 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
