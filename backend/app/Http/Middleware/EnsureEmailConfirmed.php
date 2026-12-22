<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Ordering needs a confirmed email address (D-021, C-007): 403 {message: "unverified"}. Use after auth:sanctum. */
class EnsureEmailConfirmed
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->hasVerifiedEmail()) {
            return response()->json(['message' => 'unverified'], 403);
        }

        return $next($request);
    }
}
