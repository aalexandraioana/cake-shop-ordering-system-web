<?php

namespace App\Services;

use App\Enums\Fulfilment;
use App\Enums\OrderStatus;
use App\Mail\OrderEmail;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Mail;

/**
 * What a change of the owner's calendar does to the orders already placed (plan 17). One that no longer fits is offered
 * the nearest free day and takes its place there at once, until its customer answers (D-024, D-020). One already being
 * made never moves: without deliveries it becomes a pickup the same day, and its day cannot be closed (Q-023).
 */
class RescheduleOrders
{
    public function __construct(private Feasibility $feasibility) {}

    /**
     * The orders the changed days leave out, and where each would go. Nothing is saved.
     *
     * @param  array{notice_days?: int, busy_notice_days?: int}  $notice
     * @param  list<array{date: string, busy: bool, closed: bool, no_delivery: bool, capacity?: array<string, int>}>  $days  as they would be
     * @param  array<string, array<string, mixed>>  $now  the same days as they are, from Feasibility::calendar
     * @param  array<int, string>  $chosen  the owner's own choice of a day, by order
     * @param  bool  $held  called while saving, with the days held: the orders are held too, and the other free days are not looked for
     * @return array{moves: list<array{order: Order, from: string, reason: string, date: string, options: list<string>}>, pickups: list<Order>, making: list<Order>, no_date: list<Order>, collect: list<array{orders: Collection<int, Order>, date: string, was: string, until: string}>}
     */
    public function plan(array $notice, array $days, array $now, array $chosen, bool $held = false): array
    {
        $today = today()->toDateString();
        $dates = array_column($days, 'date');
        $closing = array_column(array_filter($days, fn (array $day) => $day['closed'] && ! $now[$day['date']]['closed']), 'date');
        $stopping = array_column(array_filter($days, fn (array $day) => $day['no_delivery'] && ! $day['closed'] && ! $now[$day['date']]['no_delivery']), 'date');

        $orders = Order::query()->whereNotIn('status', Order::ENDED)
            ->where(fn ($needs) => $needs->whereIn('fulfilment_date', $dates)->orWhereIn('production_date', $dates))
            // Not answered in time: about to be cancelled (AdvanceOrders).
            ->whereNot(fn ($late) => $late->where('status', OrderStatus::WaitingForCustomer)->where('production_date', '<=', $today))
            ->with(['items' => fn ($items) => $items->orderBy('id'), 'items.product.category', 'geocode.zone', 'latestProposal'])
            ->orderBy('id')->when($held, fn ($orders) => $orders->lockForUpdate())->get()->keyBy('id');

        $reasons = $pickups = $making = [];
        foreach ($orders as $id => $order) {
            $due = $order->fulfilment_date->toDateString();
            $made = $order->production_date->toDateString();
            $closed = in_array($due, $closing, true) || in_array($made, $closing, true);
            if (! $closed && ! ($order->fulfilment === Fulfilment::Delivery && in_array($due, $stopping, true))) {
                continue;
            }
            if ($made > $today) {
                $reasons[$id] = $closed ? 'closed' : 'no_delivery';
            } elseif ($closed) {
                $making[] = $order;
            } elseif (in_array($order->status, [OrderStatus::Confirmed, OrderStatus::InProduction], true)) {
                // One the courier has left with is finished from the courier's own screen (D-017).
                $pickups[] = $order;
            }
        }
        $reasons += $this->overCapacity($days, $now, $orders, $reasons);
        ksort($reasons);

        $moving = $orders->only(array_keys($reasons));
        $places = $moving->isEmpty() ? [] : $this->feasibility->places($moving, $notice, $days, $chosen, options: ! $held);
        [$without, $moves] = $moving->values()->partition(fn (Order $order) => $places[$order->id]['date'] === null);

        return [
            'moves' => $moves->map(fn (Order $order) => ['order' => $order, 'from' => $order->fulfilment_date->toDateString(), 'reason' => $reasons[$order->id]] + $places[$order->id])->values()->all(),
            'pickups' => $pickups,
            'making' => $making,
            'no_date' => $without->values()->all(),
            'collect' => $this->toCollect($days, $closing),
        ];
    }

    /** Carries out a plan the owner has seen, inside the transaction that saves the calendar. */
    public function carryOut(array $plan): void
    {
        foreach ($plan['moves'] as ['order' => $order, 'date' => $date, 'reason' => $reason]) {
            $original = self::originalDate($order);
            // A proposal without an answer yet is replaced.
            $order->closeProposal('declined', answered: false);
            $order->proposals()->forceCreate(['original_date' => $original, 'proposed_date' => $date, 'reason' => $reason, 'status' => 'open']);
            $order->forceFill([
                'status' => OrderStatus::WaitingForCustomer,
                'fulfilment_date' => $date,
                'production_date' => $order->fulfilment_date->copy()->parse($date)->subDay()->toDateString(),
            ])->save();
            // Everything is made fresh for the new day, as in ChangeOrder.
            $order->items()->update(OrderItem::NO_TICKS);
            Mail::queue(new OrderEmail($order, 'proposal'));
        }
        foreach ($plan['pickups'] as $order) {
            $order->forceFill([
                'fulfilment' => Fulfilment::Pickup, 'address' => null, 'geocode_id' => null, 'pickup_instead' => true,
                // Today's is ready now: this email already says where it is, so the one at 10:00 is not sent too (D-013).
                'status' => $order->fulfilment_date->isToday() ? OrderStatus::ReadyForPickup : $order->status,
            ])->save();
            Mail::queue(new OrderEmail($order, 'pickup_instead'));
        }
        foreach ($plan['collect'] as $group) {
            foreach ($group['orders'] as $order) {
                Mail::queue(new OrderEmail($order, 'new_pickup_day', $group['was']));
            }
        }
    }

    /** The day the customer chose, even when another was already proposed. */
    public static function originalDate(Order $order): string
    {
        return ($order->status === OrderStatus::WaitingForCustomer ? $order->latestProposal?->original_date : null)?->toDateString()
            ?? $order->fulfilment_date->toDateString();
    }

    /**
     * The orders placed last on each day made over its capacity, until the rest fits (D-024).
     *
     * @param  Collection<int, Order>  $orders
     * @param  array<int, string>  $reasons  the orders that leave their day anyway
     * @return array<int, string>
     */
    private function overCapacity(array $days, array $now, Collection $orders, array $reasons): array
    {
        $keys = Category::query()->pluck('key', 'id');
        $units = $orders->map(fn (Order $order) => $order->items->groupBy(fn (OrderItem $item) => $keys[$item->product->category->capacity_category_id ?? $item->product->category_id])->map->sum('units'));

        $over = [];
        foreach ($days as $day) {
            // What is made today stays, and a closed day keeps nothing.
            if ($day['closed'] || $day['date'] <= today()->toDateString()) {
                continue;
            }
            $made = $orders->filter(fn (Order $order) => $order->production_date->toDateString() === $day['date'])->reverse();
            foreach ($now[$day['date']]['capacity'] as $limit) {
                $key = $limit['category'];
                $left = $limit['used'] - ($day['capacity'][$key] ?? $limit['capacity'])
                    - $made->filter(fn (Order $order) => isset($reasons[$order->id]) || isset($over[$order->id]))->sum(fn (Order $order) => $units[$order->id][$key] ?? 0);
                foreach ($made as $id => $order) {
                    if ($left <= 0) {
                        break;
                    }
                    if (isset($reasons[$id]) || isset($over[$id]) || ! isset($units[$id][$key])) {
                        continue;
                    }
                    $over[$id] = 'capacity';
                    $left -= $units[$id][$key];
                }
            }
        }

        return $over;
    }

    /**
     * The orders ready at the shop whose last day to be collected (D-020) is being closed: they wait for the next open one.
     *
     * @param  list<string>  $closing
     * @return list<array{orders: Collection<int, Order>, date: string, was: string, until: string}>
     */
    private function toCollect(array $days, array $closing): array
    {
        if ($closing === []) {
            return [];
        }
        $closed = array_column($days, 'closed', 'date');
        $groups = [];
        foreach ([$this->feasibility->lastOpenDay(), today()->toDateString()] as $date) {
            $was = $this->feasibility->nextOpenDay($date);
            if (! in_array($was, $closing, true)) {
                continue;
            }
            $orders = Order::query()->where('status', OrderStatus::ReadyForPickup)->where('fulfilment', Fulfilment::Pickup)->where('fulfilment_date', $date)->orderBy('id')->get();
            if ($orders->isNotEmpty()) {
                $groups[] = ['orders' => $orders, 'date' => $date, 'was' => $was, 'until' => $this->feasibility->nextOpenDay($date, $closed)];
            }
        }

        return $groups;
    }
}
