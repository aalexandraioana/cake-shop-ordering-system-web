<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * An order date the shop cannot fulfil. Codes only, no user-facing text: the SPA words them in
 * Romanian and English (D-005).
 */
class OrderNotFeasible extends RuntimeException
{
    /**
     * @param  string  $reason  too_soon, too_far, monday, closed, no_delivery, window_full or full
     * @param  list<string>  $categories  the category keys without room, for full
     * @param  list<string>  $alternatives  later feasible dates (Y-m-d), for full and window_full (D-009)
     */
    public function __construct(
        public readonly string $reason,
        public readonly array $categories = [],
        public readonly array $alternatives = [],
    ) {
        parent::__construct($reason);
    }
}
