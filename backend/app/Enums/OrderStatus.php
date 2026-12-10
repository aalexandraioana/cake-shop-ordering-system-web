<?php

namespace App\Enums;

/** Where an order is (D-020). The database CHECK on orders.status lists the same values. */
enum OrderStatus: string
{
    case Confirmed = 'confirmed';
    case InProduction = 'in_production';
    case OnTheWay = 'on_the_way';
    case Delivered = 'delivered';
    case ReadyForPickup = 'ready_for_pickup';
    case PickedUp = 'picked_up';
    case Unfulfilled = 'unfulfilled';
    case WaitingForCustomer = 'waiting_for_customer';
    case Cancelled = 'cancelled';
}
