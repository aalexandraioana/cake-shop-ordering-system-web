<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Mail\OrderEmail;
use App\Models\CalendarDay;
use App\Models\Order;
use App\Models\Route;
use App\Models\RouteStop;
use App\Models\User;
use App\Support\RoutePlanner;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/**
 * Today's courier route (contract C-009, plan 16). Before the start: the day's deliveries in plan 15's order, timed so
 * the first stop is reached as the window opens (D-011, D-026). Starting saves the route, puts each order on the way and
 * emails its customer (D-013, D-020); a stop is then delivered with a photo (D-028) or has a problem (D-017).
 */
class CourierRoute
{
    /** What the courier reports, as the stop keeps it (D-017). */
    private const PROBLEMS = ['no_answer' => 'nu răspunde', 'other' => 'altă problemă'];

    public function __construct(private Feasibility $feasibility) {}

    /** @return array<string, mixed> the route as C-009 shows it */
    public function today(): array
    {
        $route = $this->started();
        if ($route !== null) {
            return $this->present($route->started_at->toImmutable(), $route->started_at->toImmutable(), $route->stops->map(fn (RouteStop $stop) => [$stop->order, $stop->eta?->toImmutable(), $stop])->all());
        }

        $planned = $this->plan($this->waiting()->get());
        $first = $planned[0][1] ?? null;
        $hours = $this->feasibility->hours(today()->toDateString(), Fulfilment::Delivery);
        $opens = $hours['from'] === null ? null : CarbonImmutable::parse(today()->toDateString().' '.$hours['from']);
        // Left so the first stop is reached as the window opens.
        $departure = $first === null || $opens === null ? null : $opens->subSeconds((int) round($first * 60));

        return $this->present(null, $departure, array_map(fn (array $stop) => [$stop[0], $stop[1] === null || $departure === null ? null : $departure->addSeconds((int) round($stop[1] * 60)), null], $planned));
    }

    /** Saves the route as it is now and emails each customer; started already, nothing changes. */
    public function start(User $courier): array
    {
        DB::transaction(function () use ($courier) {
            // The day's lock (PATTERN-003): two couriers starting at once make one route.
            CalendarDay::hold(today()->toDateString());
            if ($this->started() !== null) {
                return;
            }
            $orders = $this->waiting()->lockForUpdate()->get();
            if ($orders->isEmpty()) {
                throw new ConflictHttpException('no_stops');
            }

            $now = now()->toImmutable()->startOfSecond();
            $route = new Route;
            $route->forceFill(['date' => today()->toDateString(), 'courier_id' => $courier->id, 'started_at' => $now])->save();
            foreach ($this->plan($orders) as $index => [$order, $minutes]) {
                $stop = new RouteStop;
                $stop->forceFill([
                    'route_id' => $route->id, 'order_id' => $order->id, 'position' => $index + 1,
                    'eta' => $minutes === null ? null : $now->addSeconds((int) round($minutes * 60)),
                ])->save();
                $order->forceFill(['status' => OrderStatus::OnTheWay])->save();
                Mail::queue(new OrderEmail($order, 'on_the_way'));
            }
        });

        return $this->today();
    }

    public function delivered(int $orderId, UploadedFile $photo): array
    {
        $path = $photo->store('delivery-photos', 'local') ?: throw new RuntimeException('The delivery photo could not be stored.');
        try {
            $this->mark($orderId, function (RouteStop $stop) use ($path) {
                $stop->forceFill(['delivered_at' => now(), 'photo_path' => $path])->save();
                $stop->order->forceFill(['status' => OrderStatus::Delivered])->save();
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }

        return $this->today();
    }

    public function problem(int $orderId, string $problem, ?string $note): array
    {
        $this->mark($orderId, function (RouteStop $stop) use ($problem, $note) {
            $stop->forceFill(['problem' => $problem === 'other' && $note !== null && trim($note) !== '' ? trim($note) : self::PROBLEMS[$problem]])->save();
            $stop->order->forceFill(['status' => OrderStatus::Unfulfilled])->save();
            Mail::queue(new OrderEmail($stop->order, 'unfulfilled'));
        });

        return $this->today();
    }

    /** The stop of $orderId on today's started route, or a 404. */
    public function stop(int $orderId): RouteStop
    {
        return RouteStop::query()->where('order_id', $orderId)
            ->whereHas('route', fn ($route) => $route->whereDate('date', today())->whereNotNull('started_at'))->firstOrFail();
    }

    /** Marks a stop once: there is no undo (Q-031). */
    private function mark(int $orderId, callable $change): void
    {
        DB::transaction(function () use ($orderId, $change) {
            $stop = RouteStop::query()->with('order')->lockForUpdate()->findOrFail($this->stop($orderId)->id);
            if ($stop->delivered_at !== null || $stop->problem !== null) {
                throw new ConflictHttpException('done');
            }
            $change($stop);
        });
    }

    private function started(): ?Route
    {
        return Route::query()->whereDate('date', today())->whereNotNull('started_at')
            ->with(['stops.order.items.product', 'stops.order.user', 'stops.order.geocode.zone'])->first();
    }

    /** Today's deliveries not yet on the way: confirmed or in production. */
    private function waiting()
    {
        return Order::query()->where('fulfilment', Fulfilment::Delivery)->whereDate('fulfilment_date', today())
            ->whereIn('status', [OrderStatus::Confirmed, OrderStatus::InProduction])
            ->with(['items' => fn ($items) => $items->orderBy('id'), 'items.product', 'user', 'geocode.zone'])->orderBy('id');
    }

    /**
     * Plan 15's order, then the stops whose street has no point.
     *
     * @param  Collection<int, Order>  $orders
     * @return list<array{0: Order, 1: float|null}> each order and its minutes after leaving
     */
    private function plan(Collection $orders): array
    {
        $points = $orders->filter(fn (Order $order) => $order->geocode !== null)->mapWithKeys(fn (Order $order) => [$order->id => [$order->geocode->lat, $order->geocode->lng]])->all();
        $order = RoutePlanner::order($points);
        $arrivals = RoutePlanner::arrivals(array_combine($order, array_map(fn ($id) => $points[$id], $order)) ?: []);
        $byId = $orders->keyBy('id');

        return [
            ...array_map(fn ($id) => [$byId[$id], $arrivals[$id]], $order),
            ...$orders->filter(fn (Order $o) => $o->geocode === null)->map(fn (Order $o) => [$o, null])->values()->all(),
        ];
    }

    /** @param list<array{0: Order, 1: CarbonImmutable|null, 2: RouteStop|null}> $stops */
    private function present(?CarbonImmutable $started, ?CarbonImmutable $departure, array $stops): array
    {
        $hours = $stops === [] ? ['from' => null, 'to' => null] : $this->feasibility->hours(today()->toDateString(), Fulfilment::Delivery);
        $etas = array_filter(array_map(fn (array $stop) => $stop[1], $stops));

        return [
            'date' => today()->toDateString(),
            'from' => $hours['from'],
            'to' => $hours['to'],
            'started_at' => self::time($started),
            'departure' => self::time($departure),
            'last_eta' => $etas === [] ? null : self::time(max($etas)),
            'stops' => array_map(fn (array $stop, int $index) => $this->stopOf($index + 1, ...$stop), $stops, array_keys($stops)),
        ];
    }

    private function stopOf(int $position, Order $order, ?CarbonImmutable $eta, ?RouteStop $stop): array
    {
        $state = match (true) {
            $stop?->delivered_at !== null => 'delivered',
            $stop?->problem !== null => 'problem',
            default => 'next',
        };

        return [
            'order_id' => $order->id,
            'position' => $stop?->position ?? $position,
            'address' => $order->address,
            'zone' => $order->geocode?->zone?->name,
            'lat' => $order->geocode?->lat,
            'lng' => $order->geocode?->lng,
            'recipient' => $order->recipient_name ?? $order->user->name,
            'phone' => $order->phone,
            'items' => $order->items->map(fn ($item) => ['name' => $item->product->name, 'weight_g' => $item->weight_g, 'boxes' => $item->boxes, 'pieces' => $item->pieces])->all(),
            'eta' => self::time($eta),
            'state' => $state,
            'at' => self::time(match ($state) {
                'delivered' => $stop->delivered_at,
                'problem' => $stop->updated_at,
                default => null,
            }),
            'problem' => $stop?->problem,
            'photo_url' => $stop?->photo_path === null ? null : "/api/route/orders/{$order->id}/photo",
        ];
    }

    private static function time(?CarbonInterface $at): ?string
    {
        return $at?->format('H:i');
    }
}
