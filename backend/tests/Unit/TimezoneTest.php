<?php

namespace Tests\Unit;

use Illuminate\Support\Carbon;
use Tests\TestCase;

/** D-029: the app counts days and hours in Romanian time, in winter and in summer. */
class TimezoneTest extends TestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_the_app_runs_on_romanian_time(): void
    {
        $this->assertSame('Europe/Bucharest', config('app.timezone'));
    }

    public function test_after_midnight_in_romania_it_is_already_the_next_day_in_winter(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-10 22:30:00', 'UTC')); // 00:30 in Romania (UTC+2)

        $this->assertSame('2026-12-11', today()->toDateString());
    }

    public function test_after_midnight_in_romania_it_is_already_the_next_day_in_summer(): void
    {
        Carbon::setTestNow(Carbon::parse('2027-07-01 21:30:00', 'UTC')); // 00:30 in Romania (UTC+3)

        $this->assertSame('2027-07-02', today()->toDateString());
        $this->assertSame('00:30', now()->format('H:i'));
    }
}
