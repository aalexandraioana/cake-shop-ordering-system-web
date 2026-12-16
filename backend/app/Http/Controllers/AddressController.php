<?php

namespace App\Http\Controllers;

use App\Exceptions\AddressLookupFailed;
use App\Services\AddressLookup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Is a typed address in a delivery zone? (contract C-005) */
class AddressController extends Controller
{
    /** Codes, not sentences: the SPA shows its own text in RO or EN (D-005). */
    private const ERROR_CODES = ['required' => 'required', 'string' => 'required', 'max' => 'max'];

    public function check(Request $request, AddressLookup $lookup): JsonResponse
    {
        $address = $request->validate(['address' => ['bail', 'required', 'string', 'max:255']], self::ERROR_CODES)['address'];

        try {
            $geocode = $lookup->find($address, $request->user()->id);
        } catch (AddressLookupFailed $e) {
            if ($e->reason === AddressLookupFailed::UNAVAILABLE) {
                return response()->json(['message' => $e->reason], 503);
            }
            throw ValidationException::withMessages(['address' => [$e->reason]]);
        }

        return response()->json([
            'in_zone' => $geocode->zone !== null,
            'zone' => $geocode->zone?->name,
            'matched' => $geocode->label,
        ]);
    }
}
