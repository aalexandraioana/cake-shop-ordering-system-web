<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\DatabaseRules;
use Tests\TestCase;

/** The orders table refuses what D-009, D-018 and D-020 forbid. */
class OrderConstraintTest extends TestCase
{
    use DatabaseRules, RefreshDatabase;

    private const STATUSES = ['confirmed', 'in_production', 'on_the_way', 'delivered', 'ready_for_pickup',
        'picked_up', 'unfulfilled', 'waiting_for_customer', 'cancelled'];

    public function test_it_refuses_a_status_outside_the_d020_list(): void
    {
        $this->assertRejected(fn () => $this->insertOrder(['status' => 'pending']), self::CHECK_VIOLATION, 'status "pending"');
    }

    public function test_it_accepts_each_of_the_nine_statuses(): void
    {
        foreach (self::STATUSES as $status) {
            $this->insertOrder(['status' => $status]);
        }

        $this->assertSame(9, DB::table('orders')->count());
    }

    public function test_it_refuses_a_fulfilment_other_than_delivery_or_pickup(): void
    {
        $this->assertRejected(fn () => $this->insertOrder(['fulfilment' => 'courier']), self::CHECK_VIOLATION, 'fulfilment "courier"');
    }

    public function test_the_production_date_must_be_the_day_before_the_fulfilment_date(): void
    {
        $this->assertRejected(fn () => $this->insertOrder(['production_date' => '2026-12-15']), self::CHECK_VIOLATION, 'production on the fulfilment day');
        $this->assertRejected(fn () => $this->insertOrder(['production_date' => '2026-12-13']), self::CHECK_VIOLATION, 'production two days before');

        // A Tuesday delivery is made on Monday (D-009).
        $this->insertOrder(['fulfilment_date' => '2026-12-15', 'production_date' => '2026-12-14']);
        $this->assertSame(1, DB::table('orders')->count());
    }

    public function test_a_delivery_needs_an_address_and_a_pickup_does_not(): void
    {
        $this->assertRejected(fn () => $this->insertOrder(['fulfilment' => 'delivery', 'address' => null]), self::CHECK_VIOLATION, 'a delivery without an address');

        $this->insertOrder(['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1, Cisnădie']);
        $this->insertOrder(['fulfilment' => 'pickup', 'address' => null]);
        $this->assertSame(2, DB::table('orders')->count());
    }

    public function test_it_refuses_a_negative_estimate(): void
    {
        $this->assertRejected(fn () => $this->insertOrder(['estimate' => '-1.00']), self::CHECK_VIOLATION, 'a negative estimate');
    }

    public function test_an_order_is_not_a_simulation_unless_marked(): void
    {
        $id = $this->insertOrder();

        $this->assertFalse((bool) DB::table('orders')->where('id', $id)->value('is_simulation'));
    }
}
