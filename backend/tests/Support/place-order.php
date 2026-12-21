<?php

/*
 * Places an order of one cake, or one box, in its own PHP process, for SimultaneousOrdersTest (PATTERN-004).
 * Usage: php tests/Support/place-order.php <user id> <product id> <fulfilment date> [delivery address, its street already in geocodes, or "" for a pickup] [one-time id]
 * Prints one JSON line: {"placed": <order id>} or {"refused": <reason>, "categories": [...]}.
 * Refuses to run on any database but app_test.
 */

use App\Exceptions\OrderNotFeasible;
use App\Models\Product;
use App\Models\User;
use App\Services\PlaceOrder;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';

$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDatabaseName() !== 'app_test') {
    fwrite(STDERR, "place-order.php runs only on the app_test database\n");
    exit(2);
}

[, $userId, $productId, $date] = $argv;
$address = ($argv[4] ?? '') === '' ? null : $argv[4];
$requestId = $argv[5] ?? null;

try {
    $order = app(PlaceOrder::class)->place(
        User::query()->findOrFail((int) $userId),
        ['fulfilment' => $address === null ? 'pickup' : 'delivery', 'fulfilment_date' => $date, 'address' => $address, 'phone' => '0700000000', 'request_id' => $requestId],
        [['product_id' => (int) $productId] + (Product::query()->findOrFail((int) $productId)->box_weight_g === null ? ['weight_g' => 2000] : ['boxes' => 1])],
    );
    echo json_encode(['placed' => $order->id]), "\n";
} catch (OrderNotFeasible $e) {
    echo json_encode(['refused' => $e->reason, 'categories' => $e->categories]), "\n";
}
