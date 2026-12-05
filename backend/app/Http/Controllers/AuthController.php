<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/** Session login for the SPA (D-004, contract C-002). */
class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        // Session login works only for requests from our SPA (Sanctum stateful
        // domains). Others get no session: refuse before touching the password.
        abort_unless($request->hasSession(), 403, 'Log in from the app.');

        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        if (! Auth::guard('web')->attempt($credentials)) {
            // Same message for a wrong password and an unknown email.
            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }

        // New session id after login: prevents session fixation.
        $request->session()->regenerate();

        return response()->json($this->present($request->user()));
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json($this->present($request->user()));
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    private function present(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
        ];
    }
}
