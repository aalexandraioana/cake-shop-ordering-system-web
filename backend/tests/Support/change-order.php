<?php

/*
 * Moves one order to another day in its own PHP process, for SimultaneousOrdersTest (PATTERN-004).
 * Usage: php tests/Support/change-order.php <order id> <new fulfilment date>
 * Prints one JSON line: {"placed": <order id>} or {"refused": <reason>, "categories": [...]}.
 * Refuses to run on any database but app_test.
 */

use App\Exceptions\OrderNotFeasible;
use App\Models\Order;
use App\Services\ChangeOrder;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';

$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (DB::connection()->getDatabaseName() !== 'app_test') {
    fwrite(STDERR, "change-order.php runs only on the app_test database\n");
    exit(2);
}

[, $orderId, $date] = $argv;
$order = Order::query()->with('items', 'user')->findOrFail((int) $orderId);

try {
    $changed = app(ChangeOrder::class)->change(
        $order->user,
        $order->id,
        ['fulfilment' => 'pickup', 'fulfilment_date' => $date, 'phone' => $order->phone],
        $order->items->map->only(['id', 'product_id', 'weight_g', 'boxes', 'message', 'figurines', 'notes'])->all(),
    );
    echo json_encode(['placed' => $changed?->id]), "\n";
} catch (OrderNotFeasible $e) {
    echo json_encode(['refused' => $e->reason, 'categories' => $e->categories]), "\n";
}
