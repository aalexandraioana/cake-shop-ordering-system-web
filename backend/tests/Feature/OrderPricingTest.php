<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Services\OrderPricing;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/**
 * T-04: the server computes the estimate. A cake: price per 100 g × weight, + 35 lei for figurines or a
 * special design (D-012). A box: price per 100 g × the box weight × boxes (D-032). Half-up to the ban (D-034).
 */
class OrderPricingTest extends TestCase
{
    use PlacesOrders, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
    }

    private function estimate(Product $product, array $item): array
    {
        return app(OrderPricing::class)->itemEstimate($product, $item);
    }

    private function assertRefused(Product $product, array $item, string $what): void
    {
        try {
            $this->estimate($product, $item);
            $this->fail("the estimate accepted {$what}");
        } catch (InvalidArgumentException) {
            $this->addToAssertionCount(1);
        }
    }

    public function test_a_cake_costs_its_price_per_100_g_times_its_weight(): void
    {
        $cake = Product::factory()->create(['price_per_100g' => '12.50']);

        $this->assertSame(
            ['price_per_100g' => '12.50', 'extras' => '0.00', 'estimate' => '287.50', 'units' => 1],
            $this->estimate($cake, ['weight_g' => 2300]),
        );
    }

    public function test_figurines_or_a_special_design_add_35_lei_and_a_message_is_free(): void
    {
        $cake = Product::factory()->create(['price_per_100g' => '12.50']);

        $this->assertSame(
            ['price_per_100g' => '12.50', 'extras' => '35.00', 'estimate' => '322.50', 'units' => 1],
            $this->estimate($cake, ['weight_g' => 2300, 'figurines' => true, 'message' => 'La mulți ani!']),
        );
    }

    public function test_a_box_costs_its_price_per_100_g_times_its_weight_times_the_boxes(): void
    {
        $box = Product::factory()->box()->create(['price_per_100g' => '4.20', 'box_weight_g' => 750]);

        $this->assertSame(
            ['price_per_100g' => '4.20', 'extras' => '0.00', 'estimate' => '94.50', 'units' => 3],
            $this->estimate($box, ['boxes' => 3]),
        );
    }

    public function test_the_estimate_rounds_half_up_to_the_ban(): void
    {
        // 12,35 lei × 4,5 = 55,575 lei
        $box = Product::factory()->box()->create(['price_per_100g' => '12.35', 'box_weight_g' => 450]);

        $this->assertSame('55.58', $this->estimate($box, ['boxes' => 1])['estimate']);
    }

    public function test_a_box_without_a_weight_cannot_be_ordered(): void
    {
        $box = Product::factory()->box()->create(['box_weight_g' => null]);

        $this->assertRefused($box, ['boxes' => 1], 'a box product without a weight');
    }

    public function test_a_hidden_product_cannot_be_ordered(): void
    {
        $this->assertRefused(Product::factory()->create(['active' => false]), ['weight_g' => 2000], 'a hidden cake');
        $this->assertRefused(Product::factory()->box()->create(['active' => false]), ['boxes' => 1], 'a hidden box');
    }

    public function test_a_cake_is_ordered_by_weight_from_1_5_to_4_kg_in_100_g_steps(): void
    {
        $cake = Product::factory()->create();

        $this->assertSame(1, $this->estimate($cake, ['weight_g' => 1500])['units']);
        $this->assertSame(1, $this->estimate($cake, ['weight_g' => 4000])['units']);
        $this->assertRefused($cake, [], 'a cake without a weight');
        $this->assertRefused($cake, ['weight_g' => 1400], 'a cake under 1.5 kg');
        $this->assertRefused($cake, ['weight_g' => 4100], 'a cake over 4 kg');
        $this->assertRefused($cake, ['weight_g' => 2350], 'a weight off the 100 g steps');
        $this->assertRefused($cake, ['boxes' => 2], 'a cake by the box');
        $this->assertRefused($cake, ['weight_g' => 2000, 'boxes' => 2], 'both a weight and boxes');
    }

    public function test_a_box_is_ordered_by_boxes_with_no_message_or_figurines(): void
    {
        $box = Product::factory()->box()->create();

        $this->assertRefused($box, [], 'a box without a number of boxes');
        $this->assertRefused($box, ['boxes' => 0], 'zero boxes');
        $this->assertRefused($box, ['weight_g' => 2000], 'a box by weight');
        $this->assertRefused($box, ['boxes' => 1, 'weight_g' => 2000], 'both boxes and a weight');
        $this->assertRefused($box, ['boxes' => 1, 'message' => 'La mulți ani!'], 'a message on a box');
        $this->assertRefused($box, ['boxes' => 1, 'figurines' => true], 'figurines on a box');
    }
}
