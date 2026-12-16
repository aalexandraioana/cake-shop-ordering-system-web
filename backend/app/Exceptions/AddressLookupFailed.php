<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A delivery address that could not be placed on the map, or lies outside every delivery zone (D-040). Codes only, no user-facing text (D-005), and never the
 * address itself, so it cannot reach the log.
 */
class AddressLookupFailed extends RuntimeException
{
    public const NOT_FOUND = 'not_found';

    public const OUTSIDE_ZONE = 'outside_zone';

    public const UNAVAILABLE = 'unavailable';

    /** @param  self::*  $reason */
    public function __construct(public readonly string $reason)
    {
        parent::__construct($reason);
    }
}
