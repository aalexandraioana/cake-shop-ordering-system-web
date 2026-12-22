<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Confirming a customer's email address (D-021, contract C-002, plan 10b). */
class EmailVerificationController extends Controller
{
    /** The email's link, sent back by the app: no login needed, the signature is the proof. */
    public function verify(Request $request, int $id, string $hash): Response|JsonResponse
    {
        $user = $request->hasValidSignature(absolute: false) ? User::query()->find($id) : null;
        if ($user === null || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return response()->json(['message' => 'invalid_link'], 403);
        }
        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
        }

        return response()->noContent();
    }

    /** A new link for the logged-in customer; nothing for an address already confirmed. */
    public function resend(Request $request): Response
    {
        // Today's links for the whole shop are used up: try again after midnight.
        if (! $request->user()->hasVerifiedEmail() && ! $request->user()->sendEmailVerificationNotification()) {
            return response()->noContent(429)->header('Retry-After', (string) now()->diffInSeconds(now()->addDay()->startOfDay(), true));
        }

        return response()->noContent();
    }
}
