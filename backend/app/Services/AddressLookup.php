<?php

namespace App\Services;

use App\Exceptions\AddressLookupFailed;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Places a typed address on the map, in its delivery zone or in none (D-007, D-033). Only the street and the
 * town are sent to Nominatim (C-006): a house number, flat or phone never leaves the server, so the point is
 * on the street, not at the house. A street is looked up once. Call it outside any transaction: it may wait.
 */
class AddressLookup
{
    /** The box around the three zones, west, north, east, south: places in it come first, others are still found. */
    private const VIEWBOX = '23.94,45.87,24.33,45.48';

    /** Nominatim's rank of a street; a town has a lower one, a house a higher one. */
    private const STREET_RANK = 26;

    private const MONTHS = 'ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie';

    /** @throws AddressLookupFailed */
    public function find(string $typed): Geocode
    {
        $query = self::streetAndTown($typed);
        if ($query === '') {
            throw new AddressLookupFailed(AddressLookupFailed::NOT_FOUND);
        }

        $known = $this->known($query);
        if ($known !== null) {
            return $known;
        }

        $this->waitForTurn();

        // Someone else may have looked up the same street while this request waited.
        return $this->known($query) ?? $this->lookUp($query);
    }

    /** "Str. Cetății nr. 4, ap. 2, Cisnădie" → "strada cetatii, cisnadie": what is sent, and the cache's key. */
    public static function streetAndTown(string $typed): string
    {
        $text = Str::squish(Str::lower(Str::ascii($typed)));
        $text = preg_replace([
            // Labelled details: number, block, staircase, floor, flat, interphone.
            '/\binterfon[.:\s]*[^\s,]+/',
            '/\b(?:nr|numarul|bl|bloc|sc|scara|et|etaj|ap|apartament)(?:[.\s]*[a-z]?\d+(?:\s?[a-z]\b)?(?:[\/-]\w+)*|[.\s]+[a-z]\b)/',
            '/\bparter\b/',
            // Any other number (house, postcode, phone), but not a date that names a street: 1 Decembrie 1918.
            '/\b\d{1,2} (?:'.self::MONTHS.')\b(?: (?:1[89]|20)\d{2}\b)?(*SKIP)(*FAIL)|\b[a-z]?\d+(?:\s?[a-z]\b)?(?:[\/-]\w+)*/',
            '/\bstr(?:\.\s*|\s+)/',
            '/\b(?:bd|bdul|b-dul|blvd)(?:\.\s*|\s+)/',
        ], ['', '', '', '', 'strada ', 'bulevardul '], $text);

        $parts = collect(explode(',', $text))
            ->map(fn (string $part) => trim(Str::squish($part), ' .-'))
            // The county and the country add nothing: the town is enough.
            ->reject(fn (string $part) => preg_match('/^(?:jud\.?|judetul) |^romania$|^[^a-z]*$/', $part) === 1)
            ->map(fn (string $part) => preg_replace('/^(?:mun\.?|municipiul|oras|orasul|com\.?|comuna|sat|satul|loc\.?|localitatea) /', '', $part));

        // 255: the length of geocodes.query.
        return Str::substr($parts->implode(', '), 0, 255);
    }

    /** @throws AddressLookupFailed when the street was not found in the last days */
    private function known(string $query): ?Geocode
    {
        if (Cache::has($this->missingKey($query))) {
            throw new AddressLookupFailed(AddressLookupFailed::NOT_FOUND);
        }

        return Geocode::query()->with('zone')->where('query', $query)->first();
    }

    /**
     * At most one request a second for the whole app (D-007). The lock is never released, it runs out; the
     * database counts it in whole seconds, so 2 is the smallest value that is always at least one.
     */
    private function waitForTurn(): void
    {
        try {
            Cache::lock('nominatim', 2)->block(5);
        } catch (LockTimeoutException) {
            throw new AddressLookupFailed(AddressLookupFailed::UNAVAILABLE);
        }
    }

    private function lookUp(string $query): Geocode
    {
        $street = collect($this->search($query))->first(
            fn ($place) => ($place['place_rank'] ?? 0) >= self::STREET_RANK && isset($place['address']['road'], $place['lat'], $place['lon'])
        );
        if ($street === null) {
            // Not for ever: streets are added to the map.
            Cache::put($this->missingKey($query), true, now()->addDays(7));
            throw new AddressLookupFailed(AddressLookupFailed::NOT_FOUND);
        }

        $address = $street['address'];
        $town = $address['village'] ?? $address['town'] ?? $address['city'] ?? null;
        [$lat, $lng] = [(float) $street['lat'], (float) $street['lon']];

        return Geocode::query()->createOrFirst(['query' => $query], [
            'lat' => $lat,
            'lng' => $lng,
            'label' => implode(', ', array_filter([$address['road'], $town])),
            'zone_id' => DeliveryZone::containing($lat, $lng)?->id,
        ]);
    }

    /** @return list<array<string, mixed>> */
    private function search(string $query): array
    {
        try {
            $response = Http::withUserAgent(config('services.nominatim.user_agent'))
                ->connectTimeout(3)
                ->timeout(5)
                ->get(config('services.nominatim.url').'/search', [
                    'q' => $query,
                    'format' => 'jsonv2',
                    'addressdetails' => 1,
                    'layer' => 'address',
                    'countrycodes' => 'ro',
                    'viewbox' => self::VIEWBOX,
                    'accept-language' => 'ro',
                    'limit' => 5,
                ]);
        } catch (ConnectionException) {
            // Its message holds the URL, so the address: not logged.
            Log::warning('Address lookup: no answer from Nominatim.');
            throw new AddressLookupFailed(AddressLookupFailed::UNAVAILABLE);
        }

        $places = $response->json();
        if (! $response->successful() || ! is_array($places)) {
            Log::warning('Address lookup: Nominatim refused or failed.', ['status' => $response->status()]);
            throw new AddressLookupFailed(AddressLookupFailed::UNAVAILABLE);
        }

        return $places;
    }

    private function missingKey(string $query): string
    {
        return 'geocode-missing:'.sha1($query);
    }
}
