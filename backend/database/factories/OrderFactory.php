<?php

namespace Database\Factories;

use App\Models\Order;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Order>
 */
class OrderFactory extends Factory
{
    /** A confirmed pickup on Tuesday 15 December 2026, made on Monday the 14th (D-009). */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'status' => 'confirmed',
            'fulfilment' => 'pickup',
            'fulfilment_date' => '2026-12-15',
            'production_date' => '2026-12-14',
            'phone' => '0700000000',
            'estimate' => '287.50',
        ];
    }
}
