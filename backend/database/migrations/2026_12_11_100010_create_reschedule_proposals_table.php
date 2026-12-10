<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A new date offered instead of cancelling (Q-020, D-024).
        Schema::create('reschedule_proposals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->date('proposed_date');
            // Why the order moves: capacity lowered, day closed, no deliveries.
            $table->string('reason', 40);
            $table->string('status', 10)->default('open');
            $table->timestamp('answered_at')->nullable();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE reschedule_proposals ADD CONSTRAINT reschedule_proposals_status_check
            CHECK (status IN ('open', 'accepted', 'declined'))");
        // The customer answers one proposal at a time.
        DB::statement("CREATE UNIQUE INDEX reschedule_proposals_one_open ON reschedule_proposals (order_id) WHERE status = 'open'");
    }

    public function down(): void
    {
        Schema::dropIfExists('reschedule_proposals');
    }
};
