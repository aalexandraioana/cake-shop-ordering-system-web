<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

// Guards the dev database: tests (RefreshDatabase) must never run on "app".
class TestDatabaseTest extends TestCase
{
    public function test_tests_run_on_the_app_test_database(): void
    {
        $this->assertSame('app_test', DB::connection()->getDatabaseName());
    }
}
