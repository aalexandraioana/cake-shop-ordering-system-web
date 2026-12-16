<?php

namespace App\Exceptions;

use InvalidArgumentException;

/** One item of an order that cannot be priced: which one, and OrderPricing's code for why (D-005). */
class InvalidOrderItem extends InvalidArgumentException
{
    public function __construct(public readonly int $index, string $code)
    {
        parent::__construct($code);
    }
}
