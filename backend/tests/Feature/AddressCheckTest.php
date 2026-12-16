<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Geocode;
use App\Models\User;
use Database\Seeders\DeliveryZonesSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** The address check (contract C-005): geocoding with a cache (D-007, C-006), then the zone (D-033). No test uses the network. */
class AddressCheckTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DeliveryZonesSeeder::class);
        Http::preventStrayRequests();
        // Waiting for the one-a-second turn moves the test clock instead of the real one.
        Sleep::fake(syncWithCarbon: true);
        $this->freezeTime();
    }

    private function as(Role $role): static
    {
        $user = User::factory()->create();
        $user->forceFill(['role' => $role])->save();

        return $this->actingAs($user->fresh());
    }

    private function check(mixed $address)
    {
        return $this->postJson('/api/address-check', ['address' => $address]);
    }

    /** A street as Nominatim returns it. */
    private static function street(float $lat, float $lng, array $address): array
    {
        return ['lat' => (string) $lat, 'lon' => (string) $lng, 'place_rank' => 26, 'address' => $address + ['county' => 'Sibiu']];
    }

    private static function sibiu(): array
    {
        return self::street(45.8056, 24.1558, ['road' => 'Strada de Probă', 'city' => 'Sibiu']);
    }

    /** The points are the ones DeliveryZonesSeederTest derives from the committed boundaries; Avrig is outside. */
    #[DataProvider('places')]
    public function test_an_address_is_placed_in_its_zone_or_in_none(float $lat, float $lng, array $address, ?string $zone, string $matched): void
    {
        Http::fake(['*' => Http::response([self::street($lat, $lng, $address)])]);

        $this->as(Role::Customer)->check('Strada de Probă 10')->assertOk()
            ->assertExactJson(['in_zone' => $zone !== null, 'zone' => $zone, 'matched' => $matched]);
    }

    public static function places(): array
    {
        return [
            'Sibiu' => [45.8056, 24.1558, ['road' => 'Strada A', 'city' => 'Sibiu'], 'Sibiu', 'Strada A, Sibiu'],
            'a village of Șelimbăr' => [45.7409, 24.2176, ['road' => 'Strada B', 'village' => 'Mohu'], 'Șelimbăr', 'Strada B, Mohu'],
            'Cisnădie' => [45.5722, 24.0356, ['road' => 'Strada C', 'town' => 'Cisnădie'], 'Cisnădie', 'Strada C, Cisnădie'],
            'Avrig' => [45.7266, 24.3750, ['road' => 'Strada D', 'town' => 'Avrig'], null, 'Strada D, Avrig'],
        ];
    }

    public function test_only_the_street_and_the_town_are_sent_with_the_app_identified(): void
    {
        Http::fake(['*' => Http::response([self::sibiu()])]);

        $this->as(Role::Customer)->check('Strada de Probă nr. 10, ap. 5, Sibiu')->assertOk();

        Http::assertSentCount(1);
        Http::assertSent(function (Request $request) {
            $this->assertStringStartsWith('https://nominatim.openstreetmap.org/search?', $request->url());
            $this->assertSame('strada de proba, sibiu', $request->data()['q']);
            $this->assertSame('ro', $request->data()['countrycodes']);
            $this->assertSame(['cake-ordering-web/1.0'], $request->header('User-Agent'));
            $this->assertStringNotContainsString('10', $request->data()['q']);

            return true;
        });
    }

    public function test_an_address_is_looked_up_once_whatever_its_numbers(): void
    {
        Http::fake(['*' => Http::response([self::sibiu()])]);
        $this->as(Role::Customer);

        $first = $this->check('Strada de Probă 10, ap. 5, Sibiu')->assertOk()->json();
        $second = $this->check('STR. DE PROBĂ nr. 22,  Sibiu')->assertOk()->json();

        $this->assertSame($first, $second);
        Http::assertSentCount(1);
        $geocode = Geocode::query()->sole();
        $this->assertSame('strada de proba, sibiu', $geocode->query);
        $this->assertSame('Sibiu', $geocode->zone->name);
    }

    public function test_the_first_street_is_used_not_a_town_before_it(): void
    {
        $town = ['lat' => '45.7973', 'lon' => '24.1519', 'place_rank' => 16, 'address' => ['city' => 'Sibiu']];
        Http::fake(['*' => Http::response([$town, self::sibiu()])]);

        $this->as(Role::Customer)->check('Strada de Probă, Sibiu')->assertOk()->assertJsonPath('matched', 'Strada de Probă, Sibiu');
    }

    public function test_two_new_addresses_are_at_least_a_second_apart_under_the_database_lock(): void
    {
        config(['cache.default' => 'database']);
        // Late in a second, when a lock counted in whole seconds could end too early.
        $this->travelTo(now()->startOfSecond()->addMilliseconds(900));
        $times = [];
        Http::fake(function () use (&$times) {
            $times[] = now()->getPreciseTimestamp(3);

            return Http::response([self::sibiu()]);
        });
        $this->as(Role::Customer);

        $this->check('Strada Unu, Sibiu')->assertOk();
        $this->check('Strada Doi, Sibiu')->assertOk();

        $this->assertCount(2, $times);
        $this->assertGreaterThanOrEqual(1000, $times[1] - $times[0]);
    }

    #[DataProvider('noStreet')]
    public function test_an_address_without_a_known_street_is_not_found_and_remembered_for_seven_days(array $results): void
    {
        Http::fake(['*' => Http::response($results)]);
        $this->as(Role::Customer);

        $this->check('Undeva, Sibiu')->assertUnprocessable()->assertJsonPath('errors', ['address' => ['not_found']]);
        $this->check('Undeva 3, Sibiu')->assertUnprocessable();
        Http::assertSentCount(1);
        $this->assertSame(0, Geocode::query()->count());

        $this->travel(8)->days();
        $this->check('Undeva, Sibiu')->assertUnprocessable();
        Http::assertSentCount(2);
    }

    public static function noStreet(): array
    {
        return [
            'nothing found' => [[]],
            'only the town' => [[['lat' => '45.7973', 'lon' => '24.1519', 'place_rank' => 16, 'address' => ['city' => 'Sibiu']]]],
        ];
    }

    public function test_an_address_with_nothing_but_numbers_is_not_found_without_a_request(): void
    {
        Http::fake();

        $this->as(Role::Customer)->check('10, 5')->assertUnprocessable()->assertJsonPath('errors', ['address' => ['not_found']]);
        Http::assertNothingSent();
    }

    #[DataProvider('failures')]
    public function test_a_failed_lookup_is_unavailable_and_not_remembered(int|string $failure): void
    {
        $up = false;
        Http::fake(function () use (&$up, $failure) {
            return match (true) {
                $up => Http::response([self::sibiu()]),
                is_int($failure) => Http::response('', $failure),
                $failure === 'timeout' => Http::failedConnection(),
                default => Http::response($failure),
            };
        });
        $this->as(Role::Customer);

        $this->check('Strada de Probă, Sibiu')->assertServiceUnavailable()->assertExactJson(['message' => 'unavailable']);

        $up = true;
        $this->check('Strada de Probă, Sibiu')->assertOk();
    }

    public static function failures(): array
    {
        return ['timeout' => ['timeout'], 'blocked' => [403], 'too many' => [429], 'server error' => [500], 'not JSON' => ['<html>']];
    }

    public function test_a_queue_longer_than_five_seconds_is_unavailable_without_a_request(): void
    {
        Http::fake();
        Cache::lock('nominatim', 60)->get();

        $this->as(Role::Customer)->check('Strada de Probă, Sibiu')->assertServiceUnavailable();
        Http::assertNothingSent();
    }

    public function test_only_two_new_streets_are_looked_up_at_a_time_but_known_ones_are_still_answered(): void
    {
        Http::fake(['*' => Http::response([self::sibiu()])]);
        $this->as(Role::Customer)->check('Strada de Probă, Sibiu')->assertOk();
        Cache::lock('nominatim-slot-1', 60)->get();

        $this->check('Strada Doi, Sibiu')->assertOk();

        Cache::lock('nominatim-slot-2', 60)->get();
        Sleep::fake(syncWithCarbon: true);
        $this->check('Strada Trei, Sibiu')->assertServiceUnavailable();
        Sleep::assertNeverSlept();
        $this->check('Strada de Probă 7, Sibiu')->assertOk();
        Http::assertSentCount(2);
    }

    public function test_a_customer_has_one_lookup_at_a_time(): void
    {
        Http::fake(['*' => Http::response([self::sibiu()])]);
        $this->as(Role::Customer);
        Cache::lock('address-lookup:'.auth()->id(), 60)->get();

        $this->check('Strada de Probă, Sibiu')->assertServiceUnavailable();
        Sleep::assertNeverSlept();
        Http::assertNothingSent();

        $this->as(Role::Customer)->check('Strada de Probă, Sibiu')->assertOk();
    }

    public function test_a_finished_lookup_frees_its_place_even_when_it_failed(): void
    {
        Http::fake(['*' => Http::response('', 500)]);
        $this->as(Role::Customer);

        // Each lookup moves the clock 2 seconds at most: a place kept until it runs out would refuse the third.
        foreach (['Unu', 'Doi', 'Trei', 'Patru'] as $name) {
            $this->check("Strada {$name}, Sibiu")->assertServiceUnavailable();
        }
        Http::assertSentCount(4);
    }

    #[DataProvider('badInput')]
    public function test_a_missing_or_long_address_is_refused(mixed $address, string $code): void
    {
        Http::fake();

        $this->as(Role::Customer)->check($address)->assertUnprocessable()->assertJsonPath('errors', ['address' => [$code]]);
        Http::assertNothingSent();
    }

    public static function badInput(): array
    {
        return ['missing' => [null, 'required'], 'blank' => ['  ', 'required'], 'a list' => [['Sibiu'], 'required'], 'long' => [str_repeat('a', 256), 'max']];
    }

    public function test_only_a_customer_can_check_an_address(): void
    {
        Http::fake();

        $this->check('Strada de Probă, Sibiu')->assertUnauthorized();
        foreach ([Role::Owner, Role::Confectioner, Role::Courier] as $role) {
            $this->as($role)->check('Strada de Probă, Sibiu')->assertForbidden();
        }
        Http::assertNothingSent();
    }

    public function test_the_eleventh_check_in_a_minute_is_refused_for_that_customer_only(): void
    {
        Http::fake(['*' => Http::response([self::sibiu()])]);
        $this->as(Role::Customer);

        for ($i = 0; $i < 10; $i++) {
            $this->check('Strada de Probă, Sibiu')->assertOk();
        }
        $this->check('Strada de Probă, Sibiu')->assertTooManyRequests();
        $this->as(Role::Customer)->check('Strada de Probă, Sibiu')->assertOk();
    }
}
