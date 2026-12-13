<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Controle;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class ControleApiController extends Controller
{
    /** Colonnes de la liste : sans le questionnaire ni la signature (lourds). */
    private const LIST_COLUMNS = [
        'id', 'numero', 'parcelle_id', 'producteur_id', 'village_id', 'organisation_id', 'culture_id',
        'controleur_id', 'superficie_parcelle', 'superficie_bio', 'campagne', 'created_at', 'updated_at',
    ];

    public function index(Request $request)
    {
        $user = $request->user();
        $query = Controle::select(self::LIST_COLUMNS)
            ->with([
                'parcelle:id,indice,superficie',
                'producteur' => fn ($q) => $q->withoutGlobalScopes()->select('id', 'nom', 'prenom'),
                'culture:id,nom',
            ])
            // ISOLATION : ses propres contrôles OU ceux des producteurs de sa zone
            ->where(function ($q) use ($user) {
                $q->where('controleur_id', $user->id);
                if ($user->zone_id) {
                    $q->orWhereHas('producteur', fn ($pq) => $pq->where('zone_id', $user->zone_id));
                }
            })
            ->when($request->filled('parcelle_id'), fn ($q) => $q->where('parcelle_id', $request->parcelle_id))
            ->when($request->filled('producteur_id'), fn ($q) => $q->where('producteur_id', $request->producteur_id))
            ->when($request->filled('campagne'), fn ($q) => $q->where('campagne', $request->campagne))
            ->latest()
            ->orderByDesc('id');

        return response()->json($query->paginate(min(max((int) $request->input('per_page', 20), 1), 100)));
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'numero' => 'nullable|string|max:50',
            'producteur_id' => 'required|exists:producteurs,id',
            'parcelle_id' => 'required|exists:parcelles,id',
            'culture_id' => 'required|exists:cultures,id',
            'village_id' => 'nullable|exists:villages,id',
            'organisation_id' => 'nullable|exists:organisation_paysannes,id',
            'superficie_parcelle' => 'nullable|numeric|min:0',
            'superficie_bio' => 'nullable|numeric|min:0',
            'campagne' => 'nullable|string|max:20',
            'reponses_part1' => 'nullable|array',
            'reponses_part2' => 'nullable|array',
            'autres_cultures' => 'nullable|array',
            'signature' => 'nullable|string', // signature du producteur (image base64)
        ], [
            'parcelle_id.required' => 'Sélectionnez la parcelle contrôlée.',
            'culture_id.required' => 'Sélectionnez la culture à certifier.',
            'producteur_id.required' => 'Sélectionnez le producteur.',
        ]);

        if (empty($validated['numero'])) {
            $validated['numero'] = 'CTRL-' . strtoupper(uniqid());
        }
        if (empty($validated['campagne'])) {
            $validated['campagne'] = date('Y') . '-' . (date('Y') + 1);
        }
        $validated['signature_producteur'] = $validated['signature'] ?? null;
        unset($validated['signature']);
        $validated['controleur_id'] = Auth::id();

        $controle = Controle::create($validated);

        return response()->json($controle->load(['parcelle', 'producteur', 'culture', 'controleur']), 201);
    }

    public function show(Request $request, Controle $controle)
    {
        if (! $this->peutVoir($request, $controle)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        return response()->json($controle->load([
            'parcelle', 'culture', 'village', 'organisation', 'controleur:id,name,prenom',
            'producteur' => fn ($q) => $q->withoutGlobalScopes(),
        ]));
    }

    public function update(Request $request, Controle $controle)
    {
        if ((int) $controle->controleur_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $validated = $request->validate([
            'numero' => 'sometimes|required|string|max:50',
            'superficie_parcelle' => 'nullable|numeric|min:0',
            'superficie_bio' => 'nullable|numeric|min:0',
            'campagne' => 'sometimes|required|string|max:20',
        ]);

        $controle->update($validated);

        return response()->json($controle->load(['parcelle', 'producteur', 'culture', 'controleur']));
    }

    public function destroy(Request $request, Controle $controle)
    {
        if ((int) $controle->controleur_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }
        $controle->delete();
        return response()->json(null, 204);
    }

    /** Même règle que la liste : ses propres contrôles ou ceux des producteurs de sa zone. */
    private function peutVoir(Request $request, Controle $controle): bool
    {
        $user = $request->user();
        if ((int) $controle->controleur_id === (int) $user->id) {
            return true;
        }
        return $user->zone_id
            && (int) optional($controle->producteur()->withoutGlobalScopes()->first())->zone_id === (int) $user->zone_id;
    }
}
