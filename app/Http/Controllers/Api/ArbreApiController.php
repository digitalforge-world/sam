<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Arbre;
use App\Models\Producteur;
use Illuminate\Http\Request;

/**
 * ISOLATION : un contrôleur ne voit et ne modifie que les arbres
 * des parcelles de SES producteurs.
 */
class ArbreApiController extends Controller
{
    public function index(Request $request)
    {
        $query = Arbre::with(['parcelle', 'culture'])
            ->whereIn('parcelle_id', $this->sesParcelles($request));

        if ($request->has('parcelle_id')) {
            $query->where('parcelle_id', $request->parcelle_id);
        }
        if ($request->has('culture_id')) {
            $query->where('culture_id', $request->culture_id);
        }

        return response()->json($query->paginate(20));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'parcelle_id' => 'required|exists:parcelles,id',
            'culture_id' => 'required|exists:cultures,id',
            'nombre' => 'required|integer|min:1',
        ]);

        if (! $this->parcelleEstASoi($request, $validated['parcelle_id'])) {
            return $this->refus();
        }

        $arbre = Arbre::create($validated);

        return response()->json($arbre->load(['parcelle', 'culture']), 201);
    }

    public function show(Request $request, Arbre $arbre)
    {
        if (! $this->parcelleEstASoi($request, $arbre->parcelle_id)) {
            return $this->refus();
        }
        return response()->json($arbre->load(['parcelle', 'culture']));
    }

    public function update(Request $request, Arbre $arbre)
    {
        if (! $this->parcelleEstASoi($request, $arbre->parcelle_id)) {
            return $this->refus();
        }

        $validated = $request->validate([
            'parcelle_id' => 'sometimes|required|exists:parcelles,id',
            'culture_id' => 'sometimes|required|exists:cultures,id',
            'nombre' => 'sometimes|required|integer|min:1',
        ]);

        // Pas de déplacement vers la parcelle d'un collègue
        if (isset($validated['parcelle_id']) && ! $this->parcelleEstASoi($request, $validated['parcelle_id'])) {
            return $this->refus();
        }

        $arbre->update($validated);

        return response()->json($arbre->load(['parcelle', 'culture']));
    }

    public function destroy(Request $request, Arbre $arbre)
    {
        if (! $this->parcelleEstASoi($request, $arbre->parcelle_id)) {
            return $this->refus();
        }
        $arbre->delete();
        return response()->json(null, 204);
    }

    // ─────────────────────────────────────────────────────────

    /** Sous-requête : identifiants des parcelles des producteurs de ce contrôleur. */
    private function sesParcelles(Request $request): \Closure
    {
        $controleurId = $request->user()->id;

        return fn ($q) => $q->select('parcelles.id')
            ->from('parcelles')
            ->whereIn('producteur_id', Producteur::withoutGlobalScopes()
                ->select('id')
                ->where('controleur_id', $controleurId));
    }

    private function parcelleEstASoi(Request $request, $parcelleId): bool
    {
        return \App\Models\Parcelle::whereKey($parcelleId)
            ->whereIn('id', $this->sesParcelles($request))
            ->exists();
    }

    private function refus()
    {
        return response()->json(['message' => 'Accès refusé.'], 403);
    }
}
