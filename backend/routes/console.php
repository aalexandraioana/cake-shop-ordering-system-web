<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Run by the "scheduler" container, in Romanian time (D-029). Both can run again safely.
Schedule::command('orders:advance')->everyFiveMinutes();
Schedule::command('photos:delete-old')->dailyAt('03:30');
