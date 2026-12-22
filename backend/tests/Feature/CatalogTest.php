<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** The catalog API (contract C-003): the products on sale and the estimate of one item. */
class CatalogTest extends TestCase
{
    use PlacesOrders;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
    }

    private function product(string $category, array $over = []): Product
    {
        $box = $category !== 'cake';

        return Product::factory()->create(array_merge([
            'category_id' => Category::query()->where('key', $category)->value('id'),
            'name' => "Produs {$category}",
            'box_weight_g' => $box ? 500 : null,
        ], $over));
    }

    public function test_the_catalog_lists_the_products_on_sale_in_order_with_the_notice(): void
    {
        $eclair = $this->product('eclere', ['position' => 1]);
        $cakeB = $this->product('cake', ['name' => 'Tort B', 'position' => 2, 'description' => 'Blat de cacao.']);
        $cakeA = $this->product('cake', ['name' => 'Tort A', 'position' => 1, 'price_per_100g' => '14.00']);

        $response = $this->getJson('/api/catalog')->assertOk();

        $response->assertJsonPath('notice_days', 2)->assertJsonPath('busy_notice_days', 4);
        $this->assertSame([$cakeA->id, $cakeB->id, $eclair->id], array_column($response->json('products'), 'id'));
        $response->assertJsonPath('products.0', [
            'id' => $cakeA->id,
            'category' => 'cake',
            'unit' => 'cake',
            'name' => 'Tort A',
            'description' => null,
            'price_per_100g' => '14.00',
            'price_per_piece' => null,
            'box_weight_g' => null,
            'photo_url' => null,
        ]);
        $response->assertJsonPath('products.1.description', 'Blat de cacao.');
        $response->assertJsonPath('products.2.unit', 'box');
        $response->assertJsonPath('products.2.box_weight_g', 500);
    }

    public function test_hidden_products_and_boxes_without_a_weight_are_left_out(): void
    {
        $this->product('cake', ['active' => false]);
        $this->product('tarte', ['box_weight_g' => null]);
        $onSale = $this->product('tarte');

        $products = $this->getJson('/api/catalog')->assertOk()->json('products');

        $this->assertSame([$onSale->id], array_column($products, 'id'));
    }

    public function test_an_empty_menu_gives_an_empty_list(): void
    {
        $this->getJson('/api/catalog')->assertOk()->assertJsonPath('products', []);
    }

    public function test_guests_read_the_catalog_without_a_session(): void
    {
        $cake = $this->product('cake');

        // No Origin header: not from the SPA, no session, still allowed.
        $this->getJson('/api/catalog')->assertOk();
        $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=2000")->assertOk();
    }

    /** D-012: price per 100 g × weight; figurines or a special design +35 lei. */
    public function test_a_cake_estimate_follows_the_weight_and_the_figurines(): void
    {
        $cake = $this->product('cake', ['price_per_100g' => '12.50']);

        $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=2000")
            ->assertOk()
            ->assertExactJson(['price_per_100g' => '12.50', 'price_per_piece' => null, 'extras' => '0.00', 'estimate' => '250.00']);

        $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=1500&figurines=1")
            ->assertOk()
            ->assertExactJson(['price_per_100g' => '12.50', 'price_per_piece' => null, 'extras' => '35.00', 'estimate' => '222.50']);
    }

    /** D-032: price per 100 g × the box weight × boxes. */
    public function test_a_box_estimate_follows_the_box_weight_and_the_number_of_boxes(): void
    {
        $box = $this->product('prajituri', ['price_per_100g' => '9.00', 'box_weight_g' => 600]);

        $this->getJson("/api/catalog/{$box->id}/estimate?boxes=3")
            ->assertOk()
            ->assertExactJson(['price_per_100g' => '9.00', 'price_per_piece' => null, 'extras' => '0.00', 'estimate' => '162.00']);
    }

    public function test_options_that_do_not_fit_the_product_are_refused_with_codes(): void
    {
        $cake = $this->product('cake');
        $box = $this->product('eclere');

        foreach (['weight_g=1400', 'weight_g=4100', 'weight_g=2050', 'weight_g=abc', '', 'weight_g=2000&boxes=1'] as $query) {
            $this->getJson("/api/catalog/{$cake->id}/estimate?{$query}")
                ->assertStatus(422)
                ->assertJsonPath('errors.weight_g', ['cake_weight']);
        }

        foreach (['boxes=0', '', 'boxes=2&weight_g=2000'] as $query) {
            $this->getJson("/api/catalog/{$box->id}/estimate?{$query}")
                ->assertStatus(422)
                ->assertJsonPath('errors.boxes', ['box_count']);
        }

        $this->getJson("/api/catalog/{$box->id}/estimate?boxes=1&figurines=1")
            ->assertStatus(422)
            ->assertJsonPath('errors.boxes', ['box_options']);
    }

    public function test_an_unknown_hidden_or_unorderable_product_has_no_estimate(): void
    {
        $hidden = $this->product('cake', ['active' => false]);
        $noWeight = $this->product('tarte', ['box_weight_g' => null]);

        $this->getJson('/api/catalog/999999/estimate?weight_g=2000')->assertNotFound();
        $this->getJson('/api/catalog/abc/estimate?weight_g=2000')->assertNotFound();
        // Larger than any id the database can hold.
        $this->getJson('/api/catalog/99999999999999999999/estimate?weight_g=2000')->assertNotFound();
        $this->getJson("/api/catalog/{$hidden->id}/estimate?weight_g=2000")->assertNotFound();
        $this->getJson("/api/catalog/{$noWeight->id}/estimate?boxes=1")->assertNotFound();
    }

    public function test_the_61st_estimate_in_a_minute_from_one_address_is_throttled(): void
    {
        $cake = $this->product('cake');

        for ($i = 1; $i <= 60; $i++) {
            $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=2000")->assertOk();
        }

        $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=2000")->assertStatus(429);
    }
}
