<?php

namespace App\Services;

use App\Exceptions\AddressLookupFailed;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use App\Models\User;
use Illuminate\Contracts\Cache\Lock;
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

    /**
     * Lookups at a time, waiting ones included. Each holds a PHP process for up to 10 seconds and production has
     * 5 (php-fpm's default), so the rest of the app must keep most of them.
     */
    private const SLOTS = 2;

    /** Seconds after which a place is free again even if its process died: longer than any lookup. */
    private const SLOT_SECONDS = 15;

    /** A number as typed after a street or a label: 10, 10A, 10 A, 4 bis, 10-12, 10/2, A2. */
    private const NUMBER = '[a-z]{0,2}\d+(?:[a-z]{1,3}\b)?(?:\s(?:bis|ter|[a-z])\b)*(?:[\/-]\w+)*';

    /** A label's value without digits: a letter or two, Roman numerals, or a number in words. */
    private const VALUE = '(?:[a-z]{1,2}|[ivx]+|intai|unu|doi|trei|patru|cinci|sase|sapte|opt|noua|zece|[a-z]+sprezece)\b';

    /** @throws AddressLookupFailed */
    public function find(string $typed, int $customerId): Geocode
    {
        $query = self::streetAndTown($typed);
        if ($query === '') {
            throw new AddressLookupFailed(AddressLookupFailed::NOT_FOUND);
        }

        $known = $this->known($query);
        if ($known !== null) {
            return $known;
        }

        $places = $this->takePlaces($customerId);
        try {
            $this->waitForTurn();

            // Someone else may have looked up the same street while this request waited.
            return $this->known($query) ?? $this->lookUp($query);
        } finally {
            array_walk($places, fn (Lock $place) => $place->release());
        }
    }

    /** "Str. Cetății nr. 4, ap. 2, Cisnădie" → "strada cetatii, cisnadie": what is sent, and the cache's key. */
    public static function streetAndTown(string $typed): string
    {
        $text = Str::squish(Str::lower(Str::ascii($typed)));
        $text = preg_replace([
            '/[^\s,]*\s?@\s?[^\s,]*/',
            // Up to the comma: a name has more than one word.
            '/\binterfon\b[^,]*/',
            // Labelled details: number, block, staircase, floor, flat.
            '/\b(?:nr|numarul|bl|bloc|blocul|sc|scara|et|etaj|etajul|ap|apartament|apartamentul)(?:[:.\s]*'.self::NUMBER.'|[:.\s]+'.self::VALUE.')/',
            '/\b(?:parter|tel|telefon|mobil)\b[:.]*/',
            // Any other number (house, postcode, phone), but not a date that names a street: 1 Decembrie 1918.
            '/\b\d{1,2} (?:'.self::MONTHS.')\b(?: (?:1[89]|20)\d{2}\b)?(*SKIP)(*FAIL)|\b'.self::NUMBER.'/',
            '/\bstr(?:\.\s*|\s+)/',
            '/\b(?:bd|bdul|b-dul|blvd)(?:\.\s*|\s+)/',
        ], ['', '', '', '', '', 'strada ', 'bulevardul '], $text);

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
     * One lookup at a time per customer, and SLOTS for the whole app; with no free place it fails at once.
     *
     * @return list<Lock>
     */
    private function takePlaces(int $customerId): array
    {
        $own = Cache::lock("address-lookup:{$customerId}", self::SLOT_SECONDS);
        if ($own->get()) {
            for ($i = 1; $i <= self::SLOTS; $i++) {
                $slot = Cache::lock("nominatim-slot-{$i}", self::SLOT_SECONDS);
                if ($slot->get()) {
                    return [$own, $slot];
                }
            }
            $own->release();
        }

        throw new AddressLookupFailed(AddressLookupFailed::UNAVAILABLE);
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

    /** @throws AddressLookupFailed also when the address is outside every zone (D-011, D-040) */
    public function inAZone(string $address, User $customer): Geocode
    {
        $place = $this->find($address, $customer->id);

        return $place->zone_id === null ? throw new AddressLookupFailed(AddressLookupFailed::OUTSIDE_ZONE) : $place;
    }
}
