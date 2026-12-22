<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Single pieces (plan 20b): a price per piece, the number of pieces on an order line (D-009, D-012). */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE categories DROP CONSTRAINT categories_key_check');
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_key_check CHECK (key IN ('cake', 'prajituri', 'tarte', 'eclere', 'saratele', 'bucata'))");
        DB::statement('ALTER TABLE categories DROP CONSTRAINT categories_unit_check');
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_unit_check CHECK (unit IN ('cake', 'box', 'piece'))");

        Schema::table('products', function (Blueprint $table) {
            // Lei per piece; a product has this or price_per_100g, never both.
            $table->decimal('price_per_piece', 10, 2)->nullable();
            $table->decimal('price_per_100g', 10, 2)->nullable()->change();
        });
        DB::statement('ALTER TABLE products DROP CONSTRAINT products_price_check');
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_price_check
            CHECK ((price_per_100g IS NULL) <> (price_per_piece IS NULL) AND COALESCE(price_per_100g, price_per_piece) > 0)');

        Schema::table('order_items', function (Blueprint $table) {
            $table->integer('pieces')->nullable();
            // The price when the order was placed, as price_per_100g.
            $table->decimal('price_per_piece', 10, 2)->nullable();
            $table->decimal('price_per_100g', 10, 2)->nullable()->change();
        });
        foreach (['weight_or_boxes', 'units', 'money'] as $check) {
            DB::statement("ALTER TABLE order_items DROP CONSTRAINT order_items_{$check}_check");
        }
        // A cake by weight, a box product by boxes, a piece by pieces: exactly one.
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_amount_check
            CHECK ((weight_g IS NOT NULL)::int + (boxes IS NOT NULL)::int + (pieces IS NOT NULL)::int = 1)');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_pieces_check CHECK (pieces IS NULL OR pieces >= 1)');
        // A cake is 1 unit whatever its weight; n boxes or n pieces are n units (D-009).
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_units_check
            CHECK ((weight_g IS NOT NULL AND units = 1) OR (boxes IS NOT NULL AND units = boxes) OR (pieces IS NOT NULL AND units = pieces))');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_money_check
            CHECK ((price_per_100g IS NULL) <> (price_per_piece IS NULL) AND COALESCE(price_per_100g, price_per_piece) > 0 AND extras >= 0 AND estimate >= 0)');
    }

    public function down(): void
    {
        // Refused by the database while there are pieces on the menu or in an order.
        DB::table('categories')->where('key', 'bucata')->delete();
        foreach (['amount', 'pieces', 'units', 'money'] as $check) {
            DB::statement("ALTER TABLE order_items DROP CONSTRAINT order_items_{$check}_check");
        }
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn(['pieces', 'price_per_piece']);
            $table->decimal('price_per_100g', 10, 2)->nullable(false)->change();
        });
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_weight_or_boxes_check CHECK ((weight_g IS NULL) <> (boxes IS NULL))');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_units_check
            CHECK ((weight_g IS NOT NULL AND units = 1) OR (boxes IS NOT NULL AND units = boxes))');
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_money_check CHECK (price_per_100g > 0 AND extras >= 0 AND estimate >= 0)');

        DB::statement('ALTER TABLE products DROP CONSTRAINT products_price_check');
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('price_per_piece');
            $table->decimal('price_per_100g', 10, 2)->nullable(false)->change();
        });
        DB::statement('ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (price_per_100g > 0)');

        DB::statement('ALTER TABLE categories DROP CONSTRAINT categories_unit_check');
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_unit_check CHECK (unit IN ('cake', 'box'))");
        DB::statement('ALTER TABLE categories DROP CONSTRAINT categories_key_check');
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_key_check CHECK (key IN ('cake', 'prajituri', 'tarte', 'eclere', 'saratele'))");
    }
};
