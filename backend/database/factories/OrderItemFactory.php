<?php

namespace Database\Factories;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<OrderItem>
 */
class OrderItemFactory extends Factory
{
    /** A 2.3 kg cake at 12,50 lei per 100 g: 287,50 lei, 1 unit (D-009, D-012). */
    public function definition(): array
    {
        return [
            'order_id' => Order::factory(),
            'product_id' => Product::factory(),
            'weight_g' => 2300,
            'price_per_100g' => '12.50',
            'extras' => '0.00',
            'estimate' => '287.50',
            'units' => 1,
        ];
    }
}
