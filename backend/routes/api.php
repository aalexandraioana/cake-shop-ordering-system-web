<?php

use App\Http\Controllers\AddressController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\CourierController;
use App\Http\Controllers\EmailVerificationController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\MenuController;
use App\Http\Controllers\MyOrdersController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\OwnerCalendarController;
use App\Http\Controllers\PickupController;
use App\Http\Controllers\ProductionController;
use App\Http\Controllers\ReportsController;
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
    Route::post('/email/resend', [EmailVerificationController::class, 'resend'])->middleware('throttle:verify-resend');
});

// The link in the confirmation email (D-021, C-002), sent back by the app's /confirmare-email; the signature is the proof.
Route::post('/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])
    ->where(['id' => '[0-9]{1,18}', 'hash' => '[0-9a-f]{40}'])->middleware('throttle:verify-link')->name('verification.verify');

// A customer's delivery address (C-005); POST, so that addresses stay out of URLs and access logs.
Route::post('/address-check', [AddressController::class, 'check'])->middleware(['auth:sanctum', 'role:customer', 'throttle:address']);

// A customer's orders: "Comenzile mele", the preview, placing one and changing it (C-007).
Route::middleware(['auth:sanctum', 'role:customer'])->prefix('orders')->group(function () {
    Route::get('/', [MyOrdersController::class, 'index'])->middleware('throttle:my-orders');
    Route::get('/{id}', [MyOrdersController::class, 'show'])->where('id', '[0-9]{1,18}')->middleware('throttle:my-orders');
    // POST, not PUT: PHP reads uploaded photos only from a POST.
    // The price and the free days need no confirmed address: nothing is saved or sent.
    Route::post('/preview', [OrderController::class, 'preview'])->middleware('throttle:order-preview');
    // Ordering needs a confirmed email address (D-021); the list and one order can still be read.
    Route::middleware('email-confirmed')->group(function () {
        Route::post('/{id}', [OrderController::class, 'update'])->where('id', '[0-9]{1,18}')->middleware('throttle:order');
        Route::post('/{id}/cancel', [MyOrdersController::class, 'cancel'])->where('id', '[0-9]{1,18}')->middleware('throttle:order-cancel');
        Route::post('/{id}/accept', [MyOrdersController::class, 'accept'])->where('id', '[0-9]{1,18}')->middleware('throttle:order-cancel');
        Route::post('/', [OrderController::class, 'store'])->middleware('throttle:order');
    });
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

// The owner's calendar: capacity, marked days and the notice, and the orders they move (D-008, D-009, D-024, C-010).
Route::middleware(['auth:sanctum', 'role:owner'])->prefix('calendar')->group(function () {
    Route::get('/', [OwnerCalendarController::class, 'index']);
    Route::put('/', [OwnerCalendarController::class, 'update']);
    Route::post('/preview', [OwnerCalendarController::class, 'preview']);
});

// The owner's reports of a month (D-019, C-011).
Route::get('/reports', [ReportsController::class, 'index'])->middleware(['auth:sanctum', 'role:owner']);

// Today's route, the courier's (C-009, plan 16); one route a day (D-019).
Route::middleware(['auth:sanctum', 'role:courier'])->prefix('route')->group(function () {
    Route::get('/', [CourierController::class, 'index']);
    Route::post('/start', [CourierController::class, 'start']);
    // POST, not PUT: PHP reads an uploaded photo only from a POST.
    Route::post('/orders/{id}/delivered', [CourierController::class, 'delivered'])->where('id', '[0-9]{1,18}');
    Route::post('/orders/{id}/problem', [CourierController::class, 'problem'])->where('id', '[0-9]{1,18}');
    Route::get('/orders/{id}/photo', [CourierController::class, 'photo'])->where('id', '[0-9]{1,18}');
});
