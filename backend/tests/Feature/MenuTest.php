<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\PlacesOrders;
use Tests\TestCase;

/** The owner's menu (contract C-004, D-038) and the product photos (D-039). */
class MenuTest extends TestCase
{
    use PlacesOrders;
    use RefreshDatabase;

    /** Real image bytes: the server looks at the content, not at the name. */
    private const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    private const WEBP = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

    private const JPEG = '/9j/4AAQSkZJRgABAQEAYABgAAD/2Q==';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedShop();
        Storage::fake('public');
    }

    private function as(Role $role): static
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();

        return $this->actingAs($user->fresh());
    }

    private function product(string $category, array $over = []): Product
    {
        return Product::factory()->create(array_merge([
            'category_id' => Category::query()->where('key', $category)->value('id'),
            'name' => "Produs {$category}",
            'box_weight_g' => $category === 'cake' ? null : 500,
        ], $over));
    }

    private function cakeInput(array $over = []): array
    {
        return array_merge(['category' => 'cake', 'name' => 'Tort de test', 'description' => null, 'price_per_100g' => '12.50', 'active' => true], $over);
    }

    private function boxInput(array $over = []): array
    {
        return $this->cakeInput(array_merge(['category' => 'eclere', 'name' => 'Eclere de test', 'box_weight_g' => 600], $over));
    }

    /** The input of an edit: everything but the category, which is fixed (D-038). */
    private function edit(array $input): array
    {
        unset($input['category']);

        return $input;
    }

    /** A real temporary file with these bytes, named as the browser would send it. */
    private function upload(string $bytes, string $name): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'menu');
        file_put_contents($path, $bytes);
        $this->beforeApplicationDestroyed(fn () => @unlink($path));

        return new UploadedFile($path, $name, 'image/jpeg', null, true);
    }

    private function sendPhoto(Product $product, UploadedFile $photo)
    {
        return $this->post("/api/menu/{$product->id}/photo", ['photo' => $photo], ['Accept' => 'application/json']);
    }

    public function test_only_the_owner_reaches_the_menu(): void
    {
        $cake = $this->product('cake');
        $calls = fn () => [
            $this->getJson('/api/menu'),
            $this->postJson('/api/menu', $this->cakeInput()),
            $this->putJson("/api/menu/{$cake->id}", $this->edit($this->cakeInput(['name' => 'Altul']))),
            $this->sendPhoto($cake, $this->upload(base64_decode(self::PNG), 'a.png')),
        ];

        foreach ($calls() as $response) {
            $response->assertUnauthorized();
        }
        foreach ([Role::Customer, Role::Confectioner, Role::Courier] as $role) {
            $this->as($role);
            foreach ($calls() as $response) {
                $response->assertForbidden();
            }
        }

        $this->assertSame(1, Product::count());
        $this->assertSame('Produs cake', $cake->fresh()->name);
        $this->assertNull($cake->fresh()->photo_path);
    }

    public function test_the_menu_lists_every_product_hidden_ones_too_in_catalog_order(): void
    {
        $eclair = $this->product('eclere');
        $hidden = $this->product('cake', ['active' => false, 'position' => 2]);
        $cake = $this->product('cake', ['position' => 1, 'description' => 'Blat de cacao.']);
        $noWeight = $this->product('tarte', ['box_weight_g' => null]);

        $response = $this->as(Role::Owner)->getJson('/api/menu')->assertOk();

        $this->assertSame([$cake->id, $hidden->id, $noWeight->id, $eclair->id], array_column($response->json('products'), 'id'));
        $response->assertJsonPath('products.0', [
            'id' => $cake->id,
            'category' => 'cake',
            'unit' => 'cake',
            'name' => 'Produs cake',
            'description' => 'Blat de cacao.',
            'price_per_100g' => '12.50',
            'price_per_piece' => null,
            'box_weight_g' => null,
            'photo_url' => null,
            'active' => true,
        ]);
        $response->assertJsonPath('products.1.active', false);
    }

    public function test_an_added_product_goes_on_sale_last_in_its_category(): void
    {
        $first = $this->product('cake');

        $id = $this->as(Role::Owner)->postJson('/api/menu', $this->cakeInput(['price_per_100g' => '9.5']))
            ->assertCreated()
            ->assertJsonPath('name', 'Tort de test')
            ->assertJsonPath('price_per_100g', '9.50')
            ->assertJsonPath('active', true)
            ->json('id');
        $box = $this->postJson('/api/menu', $this->boxInput())->assertCreated()->assertJsonPath('box_weight_g', 600)->json('id');

        $this->assertSame([$first->id, $id, $box], array_column($this->getJson('/api/catalog')->json('products'), 'id'));
    }

    public function test_a_product_can_be_added_hidden_then_shown_and_hidden_again(): void
    {
        $onSale = fn () => array_column($this->getJson('/api/catalog')->json('products'), 'id');

        $id = $this->as(Role::Owner)->postJson('/api/menu', $this->cakeInput(['active' => false]))->assertCreated()->json('id');
        $this->assertSame([], $onSale());

        $this->putJson("/api/menu/{$id}", $this->edit($this->cakeInput()))->assertOk()->assertJsonPath('active', true);
        $this->assertSame([$id], $onSale());

        $this->putJson("/api/menu/{$id}", $this->edit($this->cakeInput(['active' => false])))->assertOk()->assertJsonPath('active', false);
        $this->assertSame([], $onSale());
        $this->assertModelExists(Product::find($id));
    }

    public function test_an_edit_changes_the_texts_the_price_and_the_box_weight(): void
    {
        $box = $this->product('tarte', ['description' => 'Veche']);

        $this->as(Role::Owner)->putJson("/api/menu/{$box->id}", $this->edit($this->boxInput(['name' => 'Tarte noi', 'price_per_100g' => '10.25', 'box_weight_g' => 750])))
            ->assertOk()
            ->assertExactJson([
                'id' => $box->id, 'category' => 'tarte', 'unit' => 'box', 'name' => 'Tarte noi', 'description' => null,
                'price_per_100g' => '10.25', 'price_per_piece' => null, 'box_weight_g' => 750, 'photo_url' => null, 'active' => true,
            ]);
    }

    public static function wrongFields(): array
    {
        return [
            'no name' => [['name' => ' '], 'name', 'required'],
            'a name too long' => [['name' => str_repeat('a', 121)], 'name', 'max'],
            'a description too long' => [['description' => str_repeat('a', 1001)], 'description', 'max'],
            'no price' => [['price_per_100g' => ''], 'price_per_100g', 'required'],
            'a zero price' => [['price_per_100g' => '0'], 'price_per_100g', 'price'],
            'a zero price with decimals' => [['price_per_100g' => '0.00'], 'price_per_100g', 'price'],
            'a negative price' => [['price_per_100g' => '-1'], 'price_per_100g', 'price'],
            'three decimals' => [['price_per_100g' => '12.505'], 'price_per_100g', 'price'],
            'a price too large' => [['price_per_100g' => '10000'], 'price_per_100g', 'price'],
            'a price in words' => [['price_per_100g' => 'zece'], 'price_per_100g', 'price'],
            'a price in exponent form' => [['price_per_100g' => '1e3'], 'price_per_100g', 'price'],
            'no answer on sale or hidden' => [['active' => null], 'active', 'required'],
        ];
    }

    #[DataProvider('wrongFields')]
    public function test_wrong_fields_are_refused_with_codes_when_adding_and_editing(array $wrong, string $field, string $code): void
    {
        $cake = $this->product('cake');
        $this->as(Role::Owner);

        $this->postJson('/api/menu', $this->cakeInput($wrong))->assertStatus(422)->assertJsonPath('errors', [$field => [$code]]);
        $this->putJson("/api/menu/{$cake->id}", $this->edit($this->cakeInput($wrong)))->assertStatus(422)->assertJsonPath('errors', [$field => [$code]]);

        $this->assertSame(1, Product::count());
        $this->assertSame('12.50', $cake->fresh()->price_per_100g);
    }

    public function test_a_category_outside_the_four_is_refused(): void
    {
        $this->as(Role::Owner);

        $this->postJson('/api/menu', $this->cakeInput(['category' => 'candy-bar']))->assertStatus(422)->assertJsonPath('errors', ['category' => ['category']]);
        $this->postJson('/api/menu', $this->cakeInput(['category' => null]))->assertStatus(422)->assertJsonPath('errors', ['category' => ['required']]);
        $this->assertSame(0, Product::count());
    }

    /** D-032, D-038: a box is priced by its weight, so it must have one; a cake has none. */
    public function test_a_box_needs_a_weight_and_a_cake_has_none(): void
    {
        $cake = $this->product('cake');
        $box = $this->product('prajituri');
        $this->as(Role::Owner);

        foreach ([[null, 'required'], [true, 'box_weight'], ['600 g', 'box_weight'], [0, 'box_weight'], [-5, 'box_weight'], [100001, 'box_weight']] as [$weight, $code]) {
            $this->postJson('/api/menu', $this->boxInput(['box_weight_g' => $weight]))->assertStatus(422)->assertJsonPath('errors', ['box_weight_g' => [$code]]);
            $this->putJson("/api/menu/{$box->id}", $this->edit($this->boxInput(['box_weight_g' => $weight])))->assertStatus(422)->assertJsonPath('errors', ['box_weight_g' => [$code]]);
        }
        $this->postJson('/api/menu', $this->cakeInput(['box_weight_g' => 500]))->assertStatus(422)->assertJsonPath('errors', ['box_weight_g' => ['box_weight']]);
        $this->putJson("/api/menu/{$cake->id}", $this->edit($this->cakeInput(['box_weight_g' => 500])))->assertStatus(422)->assertJsonPath('errors', ['box_weight_g' => ['box_weight']]);
    }

    /** D-038: moving a product would change the load of days already booked. */
    public function test_the_category_cannot_be_changed(): void
    {
        $box = $this->product('prajituri');

        $this->as(Role::Owner)->putJson("/api/menu/{$box->id}", $this->boxInput(['category' => 'tarte']))
            ->assertStatus(422)
            ->assertJsonPath('errors', ['category' => ['fixed']]);

        $this->assertSame('prajituri', $box->fresh()->category->key);
    }

    public function test_a_price_change_leaves_the_orders_already_placed_as_they_were(): void
    {
        $this->travelTo(self::TODAY);
        $cake = $this->product('cake');
        $order = $this->place('2027-01-13', [$this->cakeItem($cake)]);

        $this->as(Role::Owner)->putJson("/api/menu/{$cake->id}", $this->edit($this->cakeInput(['price_per_100g' => '20.00'])))->assertOk();

        $order = $order->fresh('items');
        $this->assertSame('250.00', $order->estimate);
        $this->assertSame('12.50', $order->items[0]->price_per_100g);
        $this->getJson("/api/catalog/{$cake->id}/estimate?weight_g=2000")->assertJsonPath('estimate', '400.00');
    }

    public function test_an_unknown_product_is_a_404(): void
    {
        $this->as(Role::Owner);

        foreach (['999999', '99999999999999999999', 'abc'] as $id) {
            $this->putJson("/api/menu/{$id}", $this->edit($this->cakeInput()))->assertNotFound();
            $this->post("/api/menu/{$id}/photo", ['photo' => $this->upload(base64_decode(self::PNG), 'a.png')], ['Accept' => 'application/json'])->assertNotFound();
        }
    }

    /** The stored name is the server's own, with the extension of the real content. */
    public function test_jpeg_png_and_webp_photos_are_stored_and_shown_in_the_catalog(): void
    {
        $this->as(Role::Owner);

        foreach (['jpg' => self::JPEG, 'png' => self::PNG, 'webp' => self::WEBP] as $extension => $bytes) {
            $cake = $this->product('cake', ['name' => "Tort {$extension}"]);

            $url = $this->sendPhoto($cake, $this->upload(base64_decode($bytes), '../evil.html'))->assertOk()->json('photo_url');

            $path = $cake->fresh()->photo_path;
            $this->assertMatchesRegularExpression("#^products/[A-Za-z0-9]{40}\.{$extension}$#", $path);
            Storage::disk('public')->assertExists($path);
            $this->assertStringEndsWith("/storage/{$path}", $url);
            $this->assertContains($url, array_column($this->getJson('/api/catalog')->json('products'), 'photo_url'));
        }
    }

    public function test_a_new_photo_replaces_the_old_file(): void
    {
        $cake = $this->product('cake');
        $this->as(Role::Owner);
        $this->sendPhoto($cake, $this->upload(base64_decode(self::PNG), 'a.png'))->assertOk();
        $old = $cake->fresh()->photo_path;

        $this->sendPhoto($cake, $this->upload(base64_decode(self::WEBP), 'b.webp'))->assertOk();

        Storage::disk('public')->assertMissing($old);
        $this->assertSame([$cake->fresh()->photo_path], Storage::disk('public')->allFiles());
    }

    public function test_a_file_that_is_not_a_photo_or_is_too_large_is_refused_and_the_old_photo_stays(): void
    {
        $cake = $this->product('cake');
        $this->as(Role::Owner);
        $this->sendPhoto($cake, $this->upload(base64_decode(self::PNG), 'a.png'))->assertOk();
        $kept = $cake->fresh()->photo_path;

        $refused = [
            'photo_type' => $this->upload('<?php echo 1;', 'poza.jpg'),
            'photo_size' => $this->upload(base64_decode(self::PNG).str_repeat("\0", 2 * 1024 * 1024), 'mare.png'),
        ];
        foreach ($refused as $code => $file) {
            $this->sendPhoto($cake, $file)->assertStatus(422)->assertJsonPath('errors', ['photo' => [$code]]);
        }
        $this->sendPhoto($cake, $this->upload('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'a.svg'))
            ->assertStatus(422)->assertJsonPath('errors', ['photo' => ['photo_type']]);
        $this->postJson("/api/menu/{$cake->id}/photo")->assertStatus(422)->assertJsonPath('errors', ['photo' => ['required']]);

        $this->assertSame($kept, $cake->fresh()->photo_path);
        $this->assertSame([$kept], Storage::disk('public')->allFiles());
    }
}
