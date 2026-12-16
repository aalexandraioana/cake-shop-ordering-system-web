<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\MenuController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

// Public: guests browse the catalog (D-035, C-003).
Route::get('/catalog', [CatalogController::class, 'index']);
Route::get('/catalog/{id}/estimate', [CatalogController::class, 'estimate'])->where('id', '[0-9]{1,18}')->middleware('throttle:catalog');

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:register');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
});

// The owner's menu (C-004); the confectioner does not edit it (D-038).
Route::middleware(['auth:sanctum', 'role:owner'])->prefix('menu')->group(function () {
    Route::get('/', [MenuController::class, 'index']);
    Route::post('/', [MenuController::class, 'store']);
    Route::put('/{id}', [MenuController::class, 'update'])->where('id', '[0-9]{1,18}');
    Route::post('/{id}/photo', [MenuController::class, 'photo'])->where('id', '[0-9]{1,18}');
});
