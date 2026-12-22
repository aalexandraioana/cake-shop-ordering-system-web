<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // 5 login attempts per minute per email and IP.
        RateLimiter::for('login', function (Request $request) {
            return Limit::perMinute(5)->by(strtolower((string) $request->input('email')).'|'.$request->ip());
        });

        // 5 sign-ups per minute per IP (C-002).
        RateLimiter::for('register', function (Request $request) {
            return Limit::perMinute(5)->by($request->ip());
        });

        // 60 estimates per minute per IP (C-003): the product page asks again on each change.
        RateLimiter::for('catalog', function (Request $request) {
            return Limit::perMinute(60)->by($request->ip());
        });

        // 10 address checks per minute per customer (C-005): all customers share one lookup a second.
        RateLimiter::for('address', function (Request $request) {
            return Limit::perMinute(10)->by($request->user()->id);
        });

        // Per customer (C-007): 60 previews a minute, one for each change of the order, and 5 orders.
        RateLimiter::for('order-preview', function (Request $request) {
            return Limit::perMinute(60)->by($request->user()->id);
        });
        // Each its own count, so that reading the list never blocks a cancellation.
        RateLimiter::for('my-orders', function (Request $request) {
            return Limit::perMinute(60)->by($request->user()->id);
        });
        RateLimiter::for('order-cancel', function (Request $request) {
            return Limit::perMinute(60)->by($request->user()->id);
        });
        RateLimiter::for('order', function (Request $request) {
            return Limit::perMinute(5)->by($request->user()->id);
        });

        // D-021: a confirmation link at most once a minute and 5 times a day per customer, so it cannot flood anyone.
        RateLimiter::for('verify-resend', function (Request $request) {
            return [Limit::perMinute(1)->by('minute|'.$request->user()->id), Limit::perDay(5)->by('day|'.$request->user()->id)];
        });
        // The link itself: 10 tries a minute per IP.
        RateLimiter::for('verify-link', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });
    }
}
