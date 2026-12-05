<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController extends Controller
{
    /**
     * Liveness check for smoke tests and uptime monitors: the app answers
     * and the database accepts a query (contract C-001).
     */
    public function __invoke(): JsonResponse
    {
        try {
            DB::select('select 1');
        } catch (Throwable $e) {
            report($e);

            return response()->json(['status' => 'error', 'db' => 'down'], 503);
        }

        return response()->json(['status' => 'ok', 'db' => 'ok']);
    }
}
