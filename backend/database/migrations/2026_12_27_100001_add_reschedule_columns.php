<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The day the customer chose: the order itself already holds the proposed one (D-024). The table is still empty.
        Schema::table('reschedule_proposals', function (Blueprint $table) {
            $table->date('original_date');
        });
        // A delivery already being made when the deliveries of its day were stopped (Q-023).
        Schema::table('orders', function (Blueprint $table) {
            $table->boolean('pickup_instead')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('pickup_instead');
        });
        Schema::table('reschedule_proposals', function (Blueprint $table) {
            $table->dropColumn('original_date');
        });
    }
};
