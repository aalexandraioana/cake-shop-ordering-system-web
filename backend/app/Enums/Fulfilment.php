<?php

namespace App\Enums;

/** How an order reaches the customer (D-011, D-018). */
enum Fulfilment: string
{
    case Delivery = 'delivery';
    case Pickup = 'pickup';
}
