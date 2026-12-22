<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * An order line has the kind of price of its amount: pieces a price per piece, a cake or boxes a price per 100 g
 * (D-012). The code already writes them so; the database makes sure.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE order_items ADD CONSTRAINT order_items_price_kind_check CHECK ((pieces IS NULL) = (price_per_piece IS NULL))');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE order_items DROP CONSTRAINT order_items_price_kind_check');
    }
};
