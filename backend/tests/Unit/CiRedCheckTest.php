<?php

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;

// TEMPORARY: proves CI fails on a failing test. Removed right after.
class CiRedCheckTest extends TestCase
{
    public function test_ci_turns_red(): void
    {
        $this->assertTrue(false);
    }
}
