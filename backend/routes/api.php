<?php

use App\Http\Controllers\AddressController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\MenuController;
use App\Http\Controllers\MyOrdersController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\PickupController;
use App\Http\Controllers\ProductionController;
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

// A customer's delivery address (C-005); POST, so that addresses stay out of URLs and access logs.
Route::post('/address-check', [AddressController::class, 'check'])->middleware(['auth:sanctum', 'role:customer', 'throttle:address']);

// A customer's orders: "Comenzile mele", the preview, placing one and changing it (C-007).
Route::middleware(['auth:sanctum', 'role:customer'])->prefix('orders')->group(function () {
    Route::get('/', [MyOrdersController::class, 'index'])->middleware('throttle:my-orders');
    Route::get('/{id}', [MyOrdersController::class, 'show'])->where('id', '[0-9]{1,18}')->middleware('throttle:my-orders');
    // POST, not PUT: PHP reads uploaded photos only from a POST.
    Route::post('/{id}', [OrderController::class, 'update'])->where('id', '[0-9]{1,18}')->middleware('throttle:order');
    Route::post('/{id}/cancel', [MyOrdersController::class, 'cancel'])->where('id', '[0-9]{1,18}')->middleware('throttle:order-cancel');
    Route::post('/preview', [OrderController::class, 'preview'])->middleware('throttle:order-preview');
    Route::post('/', [OrderController::class, 'store'])->middleware('throttle:order');
});

// The production board (C-008), for the confectioner and the owner (D-014).
Route::middleware(['auth:sanctum', 'role:confectioner,owner'])->prefix('production')->group(function () {
    Route::get('/', [ProductionController::class, 'index']);
    Route::put('/items/{id}', [ProductionController::class, 'tick'])->where('id', '[0-9]{1,18}');
    Route::get('/items/{id}/photo', [ProductionController::class, 'photo'])->where('id', '[0-9]{1,18}');
});

// Today's pickups, the owner's only (D-025, C-008).
Route::middleware(['auth:sanctum', 'role:owner'])->prefix('pickups')->group(function () {
    Route::get('/', [PickupController::class, 'index']);
    Route::put('/{id}', [PickupController::class, 'update'])->where('id', '[0-9]{1,18}');
});

// The owner's menu (C-004); the confectioner does not edit it (D-038).
Route::middleware(['auth:sanctum', 'role:owner'])->prefix('menu')->group(function () {
    Route::get('/', [MenuController::class, 'index']);
    Route::post('/', [MenuController::class, 'store']);
    Route::put('/{id}', [MenuController::class, 'update'])->where('id', '[0-9]{1,18}');
    Route::post('/{id}/photo', [MenuController::class, 'photo'])->where('id', '[0-9]{1,18}');
});
