<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            // Indexed: read on every capacity check (D-009).
            $table->foreignId('order_id')->index()->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            // A cake is ordered by weight, a box product by the number of boxes; never both.
            $table->integer('weight_g')->nullable();
            $table->integer('boxes')->nullable();
            $table->text('message')->nullable();
            // Figurines or a special design, 35 lei (D-012).
            $table->boolean('figurines')->default(false);
            $table->text('notes')->nullable();
            $table->string('reference_photo_path')->nullable();
            // The price when the order was placed, so a later menu change does not alter it.
            $table->decimal('price_per_100g', 10, 2);
            $table->decimal('extras', 10, 2)->default(0);
            $table->decimal('estimate', 10, 2);
            // Capacity units this item uses on the production day (D-009).
            $table->integer('units');
            // Ticked on the production board.
            $table->timestamp('produced_at')->nullable();
            $table->timestamps();
        });

        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_weight_or_boxes_check
            CHECK ((weight_g IS NULL) <> (boxes IS NULL))');
        // 1.5 to 4 kg in 100 g steps (D-012).
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_weight_check
            CHECK (weight_g IS NULL OR (weight_g BETWEEN 1500 AND 4000 AND weight_g % 100 = 0))');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_boxes_check CHECK (boxes IS NULL OR boxes >= 1)');
        // A cake is 1 unit whatever its weight; n boxes are n units (D-009).
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_units_check
            CHECK ((weight_g IS NOT NULL AND units = 1) OR (boxes IS NOT NULL AND units = boxes))');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_money_check
            CHECK (price_per_100g > 0 AND extras >= 0 AND estimate >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('order_items');
    }
};
