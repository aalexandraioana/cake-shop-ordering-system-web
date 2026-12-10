<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            // Indexed: PostgreSQL does not index a foreign key by itself ("Comenzile mele").
            $table->foreignId('user_id')->index()->constrained()->restrictOnDelete();
            $table->string('status', 30)->default('confirmed');
            $table->string('fulfilment', 10);
            $table->date('fulfilment_date')->index();
            // Capacity is used on this day, not on the fulfilment day (D-009).
            $table->date('production_date')->index();
            $table->string('address')->nullable();
            $table->foreignId('geocode_id')->nullable()->constrained()->nullOnDelete();
            // Given with each order, not on the account (D-021).
            $table->string('phone', 30);
            $table->string('recipient_name', 120)->nullable();
            // Lei; the final price is set at delivery by the real weight (D-012).
            $table->decimal('estimate', 10, 2);
            // Generated for the 8 March simulation (D-027); never counted in reports.
            $table->boolean('is_simulation')->default(false);
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
        });

        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN ('confirmed', 'in_production',
            'on_the_way', 'delivered', 'ready_for_pickup', 'picked_up', 'unfulfilled', 'waiting_for_customer', 'cancelled'))");
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_fulfilment_check CHECK (fulfilment IN ('delivery', 'pickup'))");
        // Every product is made the day before (D-009).
        DB::statement('ALTER TABLE orders ADD CONSTRAINT orders_production_date_check
            CHECK (production_date = fulfilment_date - 1)');
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_delivery_address_check
            CHECK (fulfilment = 'pickup' OR address IS NOT NULL)");
        DB::statement('ALTER TABLE orders ADD CONSTRAINT orders_estimate_check CHECK (estimate >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
