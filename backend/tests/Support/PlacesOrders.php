<?php

namespace Tests\Support;

use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Services\PlaceOrder;
use Database\Seeders\CategoriesSeeder;
use Database\Seeders\ShopSettingsSeeder;

/**
 * Helpers for the capacity tests (plan 2): the seeded categories and notice values (D-008, D-009),
 * and placing an order through the service the API will call (plan 9).
 */
trait PlacesOrders
{
    /** Today is Wednesday 6 January 2027 in the capacity tests; the 60-day horizon ends on Sunday 7 March. */
    protected const TODAY = '2027-01-06 09:00:00';

    protected function seedShop(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
    }

    /** A new user has the customer role (the users.role default). */
    protected function customer(): User
    {
        return User::factory()->create();
    }

    /** A pickup order input for $date; $over replaces fields. */
    protected function orderInput(string $date, array $over = []): array
    {
        return array_merge(['fulfilment' => 'pickup', 'fulfilment_date' => $date, 'phone' => '0700000000'], $over);
    }

    protected function cakeItem(Product $cake, int $weight = 2000, array $over = []): array
    {
        return array_merge(['product_id' => $cake->id, 'weight_g' => $weight], $over);
    }

    protected function boxItem(Product $box, int $boxes = 1, array $over = []): array
    {
        return array_merge(['product_id' => $box->id, 'boxes' => $boxes], $over);
    }

    /** @param list<array<string, mixed>> $items */
    protected function place(string $date, array $items, array $over = []): Order
    {
        return app(PlaceOrder::class)->place($this->customer(), $this->orderInput($date, $over), $items);
    }
}
