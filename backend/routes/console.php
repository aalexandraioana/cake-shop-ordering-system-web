<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Stringable;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// The scheduler throws away what a job prints; what one that failed said goes to the container's log.
$logged = fn (Stringable $output) => Log::error("Scheduled job failed: {$output}");

// Run by the "scheduler" container, in Romanian time (D-029). Both can run again safely.
Schedule::command('orders:advance')->everyFiveMinutes()->onFailureWithOutput($logged);
Schedule::command('photos:delete-old')->dailyAt('03:30')->onFailureWithOutput($logged);
