<?php

namespace Tests\Feature;

use App\Models\CalendarDay;
use App\Models\Category;
use App\Models\DeliveryZone;
use App\Models\Geocode;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Services\PlaceOrder;
use Database\Seeders\CategoriesSeeder;
use Database\Seeders\ShopSettingsSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * T-03, DOD-02: two customers order the last cake of a day at the same moment; exactly one gets it.
 * Two real PHP processes (tests/Support/place-order.php) are held at the day's lock and released together
 * (PATTERN-004). No RefreshDatabase: the children must see committed rows, so this test commits its
 * setup and truncates the tables before and after. Runs on the real date: no travelTo, the children
 * have their own clock.
 */
class SimultaneousOrdersTest extends TestCase
{
    private const TABLES = 'order_items, orders, geocodes, delivery_zones, day_capacities, calendar_days, products, categories, shop_settings, users';

    private const TIMEOUT = 10;

    /** @var list<array{process: resource, stdout: resource, stderr: resource}> */
    private array $children = [];

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('migrate');
        DB::statement('TRUNCATE '.self::TABLES.' RESTART IDENTITY CASCADE');
    }

    protected function tearDown(): void
    {
        while (DB::transactionLevel() > 0) {
            DB::rollBack();
        }
        foreach ($this->children as $child) {
            proc_terminate($child['process']);
            proc_close($child['process']);
        }
        DB::statement('TRUNCATE '.self::TABLES.' RESTART IDENTITY CASCADE');
        parent::tearDown();
    }

    /** The first date from today that is not a Monday and respects the 2-day notice (D-008, D-011). */
    private function fulfilmentDate(): string
    {
        $date = today()->addDays(2);
        if ($date->isMonday()) {
            $date->addDay();
        }

        return $date->toDateString();
    }

    private function start(int $userId, int $productId, string $date, string ...$more): void
    {
        $this->startScript('place-order.php', (string) $userId, (string) $productId, $date, ...$more);
    }

    private function startScript(string $script, string ...$arguments): void
    {
        $env = array_merge(getenv(), ['APP_ENV' => 'testing', 'DB_DATABASE' => DB::connection()->getDatabaseName(), 'LOG_CHANNEL' => 'null']);
        $command = [PHP_BINARY, base_path('tests/Support/'.$script), ...$arguments];
        $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, base_path(), $env);
        $this->assertIsResource($process, 'could not start a child process');
        $this->children[] = ['process' => $process, 'stdout' => $pipes[1], 'stderr' => $pipes[2]];
    }

    /** Backends of this database, other than ours, waiting for a lock. */
    private function waitingOnALock(): int
    {
        // Inside a transaction PostgreSQL keeps one snapshot of pg_stat_activity: drop it to see the children now.
        DB::select('SELECT pg_stat_clear_snapshot()');

        return (int) DB::scalar("SELECT count(*) FROM pg_stat_activity
            WHERE datname = current_database() AND pid <> pg_backend_pid() AND wait_event_type = 'Lock'");
    }

    /** @return array<string, mixed> the child's JSON line */
    private function childResult(array $child): array
    {
        // Read while waiting, so a long error message cannot fill the pipe and block the child.
        stream_set_blocking($child['stdout'], false);
        stream_set_blocking($child['stderr'], false);
        $out = $err = '';
        $deadline = microtime(true) + self::TIMEOUT;
        do {
            $running = proc_get_status($child['process'])['running'];
            $out .= stream_get_contents($child['stdout']);
            $err .= stream_get_contents($child['stderr']);
            $this->assertLessThan($deadline, microtime(true), 'a child process did not finish in time');
            if ($running) {
                usleep(20_000);
            }
        } while ($running);
        $result = json_decode(trim($out), true);
        $this->assertIsArray($result, "a child printed no result: {$out} {$err}");

        return $result;
    }

    /**
     * Waits until every child stops at a lock, releases them together and reads their results.
     *
     * @return array{0: list<array<string, mixed>>, 1: list<array<string, mixed>>, 2: list<array<string, mixed>>} placed, refused, all
     */
    private function releaseTogether(): array
    {
        $deadline = microtime(true) + self::TIMEOUT;
        while ($this->waitingOnALock() < count($this->children)) {
            $this->assertLessThan($deadline, microtime(true), 'the orders never all waited on a lock');
            usleep(20_000);
        }
        DB::commit();

        $results = array_map(fn (array $child) => $this->childResult($child), $this->children);

        $placed = array_values(array_filter($results, fn (array $r) => isset($r['placed'])));
        $refused = array_values(array_filter($results, fn (array $r) => isset($r['refused'])));

        return [$placed, $refused, $results];
    }

    public function test_two_simultaneous_orders_for_the_last_cake_place_exactly_one(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        $date = $this->fulfilmentDate();
        $production = date('Y-m-d', strtotime("{$date} -1 day"));
        CalendarDay::query()->create(['date' => $production])
            ->capacities()->create(['category_id' => Category::query()->where('key', 'cake')->value('id'), 'capacity' => 1]);
        $product = Product::factory()->create();
        $first = User::factory()->create();
        $second = User::factory()->create();

        // The barrier: hold the production day's row, so both children stop at the same lock.
        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$production]);

        $this->start($first->id, $product->id, $date);
        $this->start($second->id, $product->id, $date);

        [$placed, $refused, $results] = $this->releaseTogether();
        $this->assertCount(1, $placed, 'exactly one order is placed: '.json_encode($results));
        $this->assertCount(1, $refused, json_encode($results));
        $this->assertSame(['refused' => 'full', 'categories' => ['cake']], $refused[0]);
        $this->assertSame(1, DB::table('orders')->count());
        $this->assertSame(1, (int) DB::table('order_items')->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.production_date', $production)->where('orders.status', '<>', 'cancelled')->sum('units'));
    }

    public function test_two_simultaneous_orders_of_different_boxes_for_the_last_shared_place_place_exactly_one(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        $date = $this->fulfilmentDate();
        $production = date('Y-m-d', strtotime("{$date} -1 day"));
        CalendarDay::query()->create(['date' => $production])
            ->capacities()->create(['category_id' => Category::query()->where('key', 'prajituri')->value('id'), 'capacity' => 1]);
        $products = array_map(fn (string $key) => Product::factory()->box()->create(['category_id' => Category::query()->where('key', $key)->value('id')]), ['tarte', 'eclere']);
        $customers = User::factory()->count(2)->create();

        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$production]);
        foreach ($products as $i => $product) {
            $this->start($customers[$i]->id, $product->id, $date);
        }

        [$placed, $refused, $results] = $this->releaseTogether();

        $this->assertCount(1, $placed, 'exactly one order is placed: '.json_encode($results));
        $this->assertCount(1, $refused, json_encode($results));
        $this->assertSame('full', $refused[0]['refused']);
        $this->assertSame(1, DB::table('orders')->count());
    }

    public function test_two_simultaneous_deliveries_for_the_last_place_of_a_window_place_exactly_one(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        $date = $this->fulfilmentDate();
        $production = date('Y-m-d', strtotime("{$date} -1 day"));
        CalendarDay::query()->create(['date' => $production]);
        $zone = DeliveryZone::query()->create(['name' => 'Sibiu', 'polygons' => [[[[24, 45], [25, 45], [25, 46], [24, 46], [24, 45]]]]]);
        Geocode::query()->create(['query' => 'strada de proba, sibiu', 'lat' => 45.7973, 'lng' => 24.1519, 'zone_id' => $zone->id]);
        Order::factory()->count(9)->create(['fulfilment' => 'delivery', 'address' => 'Strada Exemplu 1', 'fulfilment_date' => $date, 'production_date' => $production]);
        $product = Product::factory()->create();
        $customers = User::factory()->count(2)->create();

        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$production]);
        foreach ($customers as $customer) {
            $this->start($customer->id, $product->id, $date, 'Strada de Probă 10, Sibiu');
        }

        [$placed, $refused, $results] = $this->releaseTogether();

        $this->assertCount(1, $placed, 'exactly one delivery is placed: '.json_encode($results));
        $this->assertSame([['refused' => 'window_full', 'categories' => []]], $refused);
        $this->assertSame(10, DB::table('orders')->where('fulfilment_date', $date)->count());
    }

    public function test_the_same_request_sent_at_once_for_two_days_returns_the_order_saved_first(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        $date = $this->fulfilmentDate();
        $product = Product::factory()->create();
        $customer = User::factory()->create();
        $requestId = (string) Str::uuid();

        // This process saves the request for another day, which has another lock; the child has the same request.
        DB::beginTransaction();
        $first = Order::factory()->for($customer)->make();
        $first->forceFill(['request_id' => $requestId])->save();
        $this->start($customer->id, $product->id, $date, '', $requestId);

        [$placed] = $this->releaseTogether();

        $this->assertSame([['placed' => $first->id]], $placed);
        $this->assertSame(1, DB::table('orders')->count());
    }

    /** An order placed on $date by a new customer, through the service. */
    private function placed(Product $product, string $date): Order
    {
        return app(PlaceOrder::class)->place(User::factory()->create(), ['fulfilment' => 'pickup', 'fulfilment_date' => $date, 'phone' => '0700000000'], [['product_id' => $product->id, 'weight_g' => 2000]]);
    }

    /** @return array{0: string, 1: string} two days of delivery or pickup, one after the other, with their notice */
    private function twoDays(): array
    {
        $first = today()->addDays(4);
        while ($first->isMonday() || $first->copy()->addDay()->isMonday()) {
            $first->addDay();
        }

        return [$first->toDateString(), $first->copy()->addDay()->toDateString()];
    }

    public function test_a_change_and_a_new_order_for_the_last_cake_only_one_gets_it(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        [$first, $second] = $this->twoDays();
        Category::query()->where('key', 'cake')->update(['default_capacity' => 1]);
        $product = Product::factory()->create();
        $order = $this->placed($product, $second);

        // Both need the first day's production row, the earlier of the two the change holds.
        $production = date('Y-m-d', strtotime("{$first} -1 day"));
        CalendarDay::query()->firstOrCreate(['date' => $production]);
        $other = User::factory()->create();
        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$production]);
        $this->startScript('change-order.php', (string) $order->id, $first);
        $this->start($other->id, $product->id, $first);

        [$placed, $refused, $results] = $this->releaseTogether();

        $this->assertCount(1, $placed, json_encode($results));
        $this->assertSame([['refused' => 'full', 'categories' => ['cake']]], $refused);
        $this->assertSame(1, Order::query()->where('production_date', $production)->count());
    }

    public function test_two_orders_changing_days_with_each_other_do_not_block(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        [$first, $second] = $this->twoDays();
        $product = Product::factory()->create();
        $early = $this->placed($product, $first);
        $late = $this->placed($product, $second);

        // Held at the earlier day: a change that took the later one first would now hold it, and block the other.
        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$early->production_date->toDateString()]);
        $this->startScript('change-order.php', (string) $early->id, $second);
        // First in the queue, so that the wrong order of locks would always end in a deadlock.
        $deadline = microtime(true) + self::TIMEOUT;
        while ($this->waitingOnALock() < 1) {
            $this->assertLessThan($deadline, microtime(true), 'the first change never waited on the lock');
            usleep(20_000);
        }
        $this->startScript('change-order.php', (string) $late->id, $first);

        [$placed, , $results] = $this->releaseTogether();

        $this->assertCount(2, $placed, json_encode($results));
        $this->assertSame([$second, $first], [$early->fresh()->fulfilment_date->toDateString(), $late->fresh()->fulfilment_date->toDateString()]);
    }

    public function test_closing_a_day_while_an_order_for_it_is_placed_only_one_succeeds(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        $date = $this->fulfilmentDate();
        $production = date('Y-m-d', strtotime("{$date} -1 day"));
        CalendarDay::query()->create(['date' => $production]);
        $product = Product::factory()->create();
        $customer = User::factory()->create();

        // The order holds only its production day, the day before the one being closed: closing must wait there too.
        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$production]);
        $this->startScript('change-calendar.php', $date);
        $this->start($customer->id, $product->id, $date);

        [$placed, $refused, $results] = $this->releaseTogether();

        $this->assertCount(1, $placed, json_encode($results));
        $this->assertCount(1, $refused, json_encode($results));
        $closed = CalendarDay::query()->where('date', $date)->where('is_closed', true)->exists();
        $order = Order::query()->value('id');
        $this->assertSame($closed ? ['refused' => 'closed', 'categories' => []] : ['refused' => 'has_orders', 'orders' => [$order]], $refused[0]);
        $this->assertSame($closed ? 0 : 1, Order::query()->count());
    }

    public function test_a_proposed_day_and_a_new_order_for_the_last_cake_only_one_gets_it(): void
    {
        $this->seed([CategoriesSeeder::class, ShopSettingsSeeder::class]);
        [$first, $second] = $this->twoDays();
        Category::query()->where('key', 'cake')->update(['default_capacity' => 1]);
        $product = Product::factory()->create();
        $moved = $this->placed($product, $second);
        $other = User::factory()->create();

        // The owner closes the second day and proposes the first; a customer orders the first day's only cake.
        $production = date('Y-m-d', strtotime("{$first} -1 day"));
        CalendarDay::query()->firstOrCreate(['date' => $production]);
        DB::beginTransaction();
        DB::select('SELECT date FROM calendar_days WHERE date = ? FOR UPDATE', [$production]);
        $this->startScript('change-calendar.php', $second, (string) $moved->id, $first);
        $this->start($other->id, $product->id, $first);

        [$placed, $refused, $results] = $this->releaseTogether();

        $this->assertCount(1, $placed, json_encode($results));
        $closed = CalendarDay::query()->where('date', $second)->where('is_closed', true)->exists();
        $this->assertSame([$closed ? ['refused' => 'full', 'categories' => ['cake']] : ['refused' => 'has_orders', 'orders' => [$moved->id]]], $refused);
        $this->assertSame($closed ? [$first, 'waiting_for_customer'] : [$second, 'confirmed'], [$moved->fresh()->fulfilment_date->toDateString(), $moved->fresh()->status->value]);
        $this->assertSame(1, Order::query()->where('production_date', $production)->count());
    }
}
