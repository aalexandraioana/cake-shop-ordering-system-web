<?php

namespace App\Http\Controllers;

use App\Services\CourierRoute;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/** The courier's route (contract C-009, plan 16): today's stops, starting, delivered with a photo, a problem. */
class CourierController extends Controller
{
    private const ERROR_CODES = [
        'required' => 'required', 'in' => 'invalid', 'string' => 'invalid', 'note.max' => 'invalid',
        'photo.uploaded' => 'photo_size', 'photo.max' => 'photo_size', 'photo.file' => 'photo_type', 'photo.mimetypes' => 'photo_type',
    ];

    public function __construct(private CourierRoute $route) {}

    public function index(): JsonResponse
    {
        return response()->json($this->route->today());
    }

    public function start(Request $request): JsonResponse
    {
        return $this->answer(fn () => $this->route->start($request->user()));
    }

    public function delivered(Request $request, int $id): JsonResponse
    {
        $this->route->stop($id);
        $data = $request->validate(['photo' => ['bail', 'required', 'file', 'mimetypes:image/jpeg,image/png,image/webp', 'max:2048']], self::ERROR_CODES);

        return $this->answer(fn () => $this->route->delivered($id, $data['photo']));
    }

    public function problem(Request $request, int $id): JsonResponse
    {
        $this->route->stop($id);
        $data = $request->validate([
            'problem' => ['bail', 'required', 'string', 'in:no_answer,other'],
            'note' => ['bail', 'nullable', 'string', 'max:500'],
        ], self::ERROR_CODES);

        return $this->answer(fn () => $this->route->problem($id, $data['problem'], $data['note'] ?? null));
    }

    /** The delivery photo, private (D-028): never kept by a browser or a proxy. */
    public function photo(int $id): StreamedResponse
    {
        $path = $this->route->stop($id)->photo_path;
        abort_if($path === null || ! Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, ['Cache-Control' => 'private, no-store']);
    }

    private function answer(callable $do): JsonResponse
    {
        try {
            return response()->json($do());
        } catch (ConflictHttpException $e) {
            return response()->json(['message' => $e->getMessage()], 409);
        }
    }
}
