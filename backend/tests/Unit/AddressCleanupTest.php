<?php

namespace Tests\Unit;

use App\Services\AddressLookup;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** What leaves the server for a typed address: the street and the town only, never a number (D-007, C-006). */
class AddressCleanupTest extends TestCase
{
    #[DataProvider('addresses')]
    public function test_only_the_street_and_the_town_are_kept(string $typed, string $expected): void
    {
        $this->assertSame($expected, AddressLookup::streetAndTown($typed));
    }

    public static function addresses(): array
    {
        return [
            'nothing to remove' => ['Strada Nicolae Bălcescu, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a house number' => ['Strada Nicolae Bălcescu 10, Sibiu', 'strada nicolae balcescu, sibiu'],
            'no commas' => ['Strada Nicolae Bălcescu 10 Sibiu', 'strada nicolae balcescu sibiu'],
            'labelled number, block and flat' => ['Str. Nicolae Bălcescu nr. 10, bl. 3, sc. B, et. 2, ap. 5, Sibiu', 'strada nicolae balcescu, sibiu'],
            'labels without points or spaces' => ['strada nicolae balcescu nr10 bl3 ap5, sibiu', 'strada nicolae balcescu, sibiu'],
            'long labels' => ['Strada Nicolae Bălcescu numărul 10 bloc A2 scara 1 etaj 3 apartament 12, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a ground floor' => ['Strada Nicolae Bălcescu 10, parter, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a name on the interphone' => ['Strada Nicolae Bălcescu 10, interfon Popescu, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a letter after the number' => ['Strada Nicolae Bălcescu 10A, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a separate letter after the number' => ['Strada Nicolae Bălcescu 10 A, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a range' => ['Strada Nicolae Bălcescu 10-12, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a fraction' => ['Strada Nicolae Bălcescu 10/2, Sibiu', 'strada nicolae balcescu, sibiu'],
            'a postcode' => ['Strada Nicolae Bălcescu 10, 550159 Sibiu', 'strada nicolae balcescu, sibiu'],
            'a phone number' => ['Strada Nicolae Bălcescu 10, Sibiu, 0700 000 000', 'strada nicolae balcescu, sibiu'],
            'cedilla letters' => ["Strada Cet\u{0103}\u{0163}ii 4, Cisn\u{0103}die", 'strada cetatii, cisnadie'],
            'comma letters, capitals and spaces' => ['  STRADA   CETĂȚII 4 ,CISNĂDIE ', 'strada cetatii, cisnadie'],
            'a date in the street name' => ['Strada 1 Decembrie 1918 nr. 7, Sibiu', 'strada 1 decembrie 1918, sibiu'],
            'a date, then a bare number' => ['Strada 9 Mai 22, Sibiu', 'strada 9 mai, sibiu'],
            'a date with its year, then a bare number' => ['Str. 22 Decembrie 1989 14 Sibiu', 'strada 22 decembrie 1989 sibiu'],
            'a boulevard, shortened' => ['Bd. Victoriei 5, Sibiu', 'bulevardul victoriei, sibiu'],
            'the county and the country' => ['Strada Cetății 4, Cisnădie, jud. Sibiu, România', 'strada cetatii, cisnadie'],
            'a kind of locality before its name' => ['Strada Cetății 4, oraș Cisnădie, județul Sibiu', 'strada cetatii, cisnadie'],
            'only numbers' => ['10, 5', ''],
            'an email address' => ['Strada Cetății 10, ana85.pop@example.com, Sibiu', 'strada cetatii, sibiu'],
            'an email address without spaces' => ['Strada Cetății 10,ana@example.com,Sibiu', 'strada cetatii, sibiu'],
            'bis, apart' => ['Strada Cetății nr. 4 bis, Cisnădie', 'strada cetatii, cisnadie'],
            'bis, together' => ['Strada Cetății 4bis, Cisnădie', 'strada cetatii, cisnadie'],
            'a letter and bis' => ['Strada Cetății 4 A bis, Cisnădie', 'strada cetatii, cisnadie'],
            'colons after the labels' => ['Strada Cetății nr: 4, ap: 5, Cisnădie', 'strada cetatii, cisnadie'],
            'two letters after the number' => ['Strada Cetății 10AB, Cisnădie', 'strada cetatii, cisnadie'],
            'a block with two letters' => ['Strada Cetății 4, bl. AB2, Cisnădie', 'strada cetatii, cisnadie'],
            'a floor in Roman numerals' => ['Strada Cetății 4, et. III, Cisnădie', 'strada cetatii, cisnadie'],
            'values in words' => ['Strada Cetății 4, etajul întâi, ap. doisprezece, Cisnădie', 'strada cetatii, cisnadie'],
            'a labelled phone' => ['Strada Cetății 4, tel: 0700.000.000, Cisnădie', 'strada cetatii, cisnadie'],
            'a full name on the interphone' => ['Strada Cetății 4, interfon Ana Popescu, Cisnădie', 'strada cetatii, cisnadie'],
            'street names that look like labels' => ['Strada Blocului 4, Sibiu', 'strada blocului, sibiu'],
        ];
    }
}
