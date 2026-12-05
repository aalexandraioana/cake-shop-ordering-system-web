<?php

// Passwords for the seeded test accounts, one per role (TestAccountsSeeder).
// Read here, not with env() in the seeder: env() returns null once config is cached.
return [
    'passwords' => [
        'owner' => env('TEST_PASSWORD_OWNER'),
        'confectioner' => env('TEST_PASSWORD_CONFECTIONER'),
        'courier' => env('TEST_PASSWORD_COURIER'),
        'customer' => env('TEST_PASSWORD_CUSTOMER'),
    ],
];
