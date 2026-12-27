<?php

/*
 * Closes one day in the owner's calendar in its own PHP process, for SimultaneousOrdersTest (PATTERN-004).
 * Usage: php tests/Support/change-calendar.php <date>
 * Prints one JSON line: {"placed": <the date closed>} or {"refused": "has_orders", "orders": [<their numbers>]}.
 * Refuses to run on any database but app_test.
 */

use App\Services\ChangeCalendar;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';

$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDatabaseName() !== 'app_test') {
    fwrite(STDERR, "change-calendar.php runs only on the app_test database\n");
    exit(2);
}

[, $date] = $argv;

$refused = app(ChangeCalendar::class)->change(2, 4, [['date' => $date, 'busy' => false, 'closed' => true, 'no_delivery' => false]]);
echo json_encode($refused === [] ? ['placed' => $date] : ['refused' => 'has_orders', 'orders' => $refused[0]['pickups']]), "\n";
