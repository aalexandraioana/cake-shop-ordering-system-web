<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            // The category whose daily limit this one uses; null: its own (D-009).
            $table->foreignId('capacity_category_id')->nullable()->constrained('categories')->restrictOnDelete();
        });
        $this->keys(['cake', 'prajituri', 'tarte', 'eclere', 'saratele']);

        // A shop that already has its categories: the seeder leaves those as they are.
        DB::statement("UPDATE categories SET capacity_category_id = (SELECT id FROM categories WHERE key = 'prajituri')
            WHERE key IN ('tarte', 'eclere')");
    }

    public function down(): void
    {
        // Refused by the database while there are sărățele on the menu.
        DB::table('categories')->where('key', 'saratele')->delete();
        $this->keys(['cake', 'prajituri', 'tarte', 'eclere']);
        Schema::table('categories', function (Blueprint $table) {
            $table->dropConstrainedForeignId('capacity_category_id');
        });
    }

    /** @param  list<string>  $keys */
    private function keys(array $keys): void
    {
        DB::statement('ALTER TABLE categories DROP CONSTRAINT categories_key_check');
        DB::statement("ALTER TABLE categories ADD CONSTRAINT categories_key_check CHECK (key IN ('".implode("', '", $keys)."'))");
    }
};
