<?php

namespace App\Http\Controllers;

use App\Enums\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Session login and sign-up for the SPA (D-004, contract C-002). */
class AuthController extends Controller
{
    /**
     * Sign-up errors are codes, not sentences: the SPA shows its own text in RO or EN (D-005).
     * Keys are Laravel's rule names; the Password rule reports password.mixed, .numbers, .symbols.
     */
    private const ERROR_CODES = [
        'required' => 'required',
        'string' => 'required',
        'email' => 'email',
        'max' => 'max',
        'min' => 'min',
        'unique' => 'taken',
        'accepted' => 'accepted',
        'password.mixed' => 'mixed',
        'password.numbers' => 'numbers',
        'password.symbols' => 'symbols',
    ];

    public function register(Request $request): JsonResponse
    {
        // Like login: only from our SPA, which gets a session.
        abort_unless($request->hasSession(), 403, 'Sign up from the app.');
        $this->normaliseEmail($request);
        // An account never confirmed in its 24 hours does not keep the address from its owner (the user, 2026-12-22).
        // It could not order, so it has no orders.
        User::query()->where('email', $request->input('email'))->whereNull('email_verified_at')->where('role', Role::Customer)
            ->where('created_at', '<', now()->subDay())->whereDoesntHave('orders')->delete();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            // D-036: 8 to 72 characters (bcrypt reads only 72 bytes), mixed case, a digit and a symbol.
            'password' => ['required', 'string', 'max:72', Password::min(8)->mixedCase()->numbers()->symbols()],
            // D-021: only people aged 16 or over can have an account; no birth date is stored.
            'age_confirmed' => ['accepted'],
        ], self::ERROR_CODES);

        $user = new User(['name' => $data['name'], 'email' => $data['email'], 'password' => $data['password']]);
        // Every sign-up is a customer; the role never comes from the input.
        $user->forceFill(['role' => Role::Customer])->save();
        // D-021: the address is confirmed with a link before the customer can order.
        $user->sendEmailVerificationNotification();

        Auth::guard('web')->login($user);
        // New session id after sign-up, as after login: prevents session fixation.
        $request->session()->regenerate();

        return response()->json($this->present($user), 201);
    }

    public function login(Request $request): JsonResponse
    {
        // Session login works only for requests from our SPA (Sanctum stateful
        // domains). Others get no session: refuse before touching the password.
        abort_unless($request->hasSession(), 403, 'Log in from the app.');
        $this->normaliseEmail($request);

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

    /** Emails are stored and compared lowercased (C-002); the TrimStrings middleware already trimmed them. */
    private function normaliseEmail(Request $request): void
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => mb_strtolower(trim($request->input('email')))]);
        }
    }

    private function present(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'email_verified' => $user->hasVerifiedEmail(),
        ];
    }
}
