<?php

/*
 * Closes one day in the owner's calendar in its own PHP process, for SimultaneousOrdersTest (PATTERN-004).
 * Usage: php tests/Support/change-calendar.php <date> [<order> <the day proposed for it>]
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
$moves = isset($argv[2]) ? [['order' => (int) $argv[2], 'date' => $argv[3]]] : [];

$plan = app(ChangeCalendar::class)->change([], [['date' => $date, 'closed' => true]], $moves);
echo json_encode($plan['saved'] ? ['placed' => $date] : ['refused' => 'has_orders', 'orders' => array_map(fn (array $move) => $move['order']->id, $plan['moves'])]), "\n";
