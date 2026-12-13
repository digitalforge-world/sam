<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Identification;
use App\Models\IdentificationValidation;
use App\Models\Parcelle;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * API mobile des identifications.
 * Circuit : le contrôleur soumet → l'admin approuve ou rejette (avec motif, côté web)
 * → si rejet, le contrôleur corrige et renvoie (update) → nouvelle validation.
 */
class IdentificationApiController extends Controller
{
    private const DATE_FIELDS = [
        'date_preparation_sol', 'date_semis', 'date_sarclage_1',
        'date_sarclage_2', 'date_fertilisation', 'date_recolte',
    ];

    /** Colonnes de la liste mobile : sans photo / signature base64 (trop lourdes). */
    private const LIST_COLUMNS = [
        'id', 'numero', 'producteur_id', 'controleur_id', 'nom_parcelle', 'superficie',
        'campagne', 'statut', 'approbation', 'motif_rejet', 'valide_le', 'soumissions',
        'resoumis_le', 'created_at', 'updated_at',
    ];

    public function index(Request $request)
    {
        $request->validate([
            'statut' => 'nullable|in:EN_ATTENTE,APPROUVE,REJETE',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        // ISOLATION : un contrôleur ne voit que ses propres identifications
        $base = Identification::where('controleur_id', $request->user()->id)
            ->when($request->filled('producteur_id'), fn ($q) => $q->where('producteur_id', $request->producteur_id))
            ->when($request->filled('campagne'), fn ($q) => $q->where('campagne', $request->campagne));

        $counts = (clone $base)
            ->selectRaw('statut, COUNT(*) as total')
            ->groupBy('statut')
            ->pluck('total', 'statut');

        $page = (clone $base)
            ->select(self::LIST_COLUMNS)
            ->with('producteur:id,nom,prenom')
            ->when($request->filled('statut'), fn ($q) => $q->where('statut', $request->statut))
            ->latest('updated_at')
            ->orderByDesc('id')
            ->paginate((int) $request->input('per_page', 20));

        return response()->json(array_merge($page->toArray(), [
            'counts' => [
                Identification::EN_ATTENTE => (int) ($counts[Identification::EN_ATTENTE] ?? 0),
                Identification::REJETE => (int) ($counts[Identification::REJETE] ?? 0),
                Identification::APPROUVE => (int) ($counts[Identification::APPROUVE] ?? 0),
            ],
        ]));
    }

    public function store(Request $request)
    {
        $validated = $request->validate($this->rules(creation: true));

        if (empty($validated['numero'])) {
            $validated['numero'] = 'ID-' . strtoupper(uniqid());
        }
        if (empty($validated['campagne'])) {
            $validated['campagne'] = date('Y') . '-' . (date('Y') + 1);
        }
        $validated['controleur_id'] = $request->user()->id;
        $validated = $this->normaliserDates($validated);

        return DB::transaction(function () use ($validated, $request) {
            $identification = new Identification($validated);
            $identification->statut = Identification::EN_ATTENTE;
            $identification->soumissions = 1;

            // ── Création automatique de la PARCELLE rattachée au producteur ──
            $parcelle = Parcelle::create($this->donneesParcelle($identification) + [
                'bio' => true,
                'approbation_production' => 'BIO',
            ]);
            $identification->parcelle_id = $parcelle->id;
            $identification->save();

            $identification->journaliser(IdentificationValidation::SOUMISE, $request->user()->id);

            return response()->json($identification->load(['producteur', 'controleur']), 201);
        });
    }

    public function show(Request $request, Identification $identification)
    {
        if (! $this->estProprietaire($request, $identification)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        return response()->json($identification->load([
            'producteur' => fn ($q) => $q->withoutGlobalScopes(),
            'controleur:id,name,prenom',
            'validateur:id,name,prenom',
            'validations.user:id,name,prenom',
            'culture:id,nom',
            'villageRef:id,nom',
            'organisationRef' => fn ($q) => $q->withoutGlobalScopes()->select('id', 'nom'),
        ]));
    }

    /**
     * Correction d'une identification REJETÉE par le contrôleur, puis renvoi en validation.
     * Le contrôleur ne peut jamais changer lui-même le statut.
     */
    public function update(Request $request, Identification $identification)
    {
        if (! $this->estProprietaire($request, $identification)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        if ($identification->statut !== Identification::REJETE) {
            $message = $identification->statut === Identification::APPROUVE
                ? 'Cette identification est déjà approuvée : elle ne peut plus être modifiée.'
                : 'Cette identification est en cours de validation : elle ne peut pas être modifiée pour le moment.';
            return response()->json(['message' => $message], 409);
        }

        $rules = $this->rules(creation: false);
        unset($rules['numero'], $rules['campagne']); // identifiants figés après la première soumission
        $validated = $this->normaliserDates($request->validate($rules));

        return DB::transaction(function () use ($identification, $validated, $request) {
            $identification->fill($validated);
            $identification->statut = Identification::EN_ATTENTE;
            $identification->soumissions = ($identification->soumissions ?: 1) + 1;
            $identification->resoumis_le = now();
            $identification->valide_par = null;
            $identification->valide_le = null;
            // motif_rejet est conservé : l'admin voit ce qui devait être corrigé
            $identification->save();

            $identification->parcelle?->update($this->donneesParcelle($identification));

            $identification->journaliser(IdentificationValidation::RESOUMISE, $request->user()->id);

            return response()->json($identification->fresh()->load(['producteur', 'controleur']));
        });
    }

    public function destroy(Request $request, Identification $identification)
    {
        if (! $this->estProprietaire($request, $identification)) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }
        $identification->delete();
        return response()->json(null, 204);
    }

    // ─────────────────────────────────────────────────────────

    private function estProprietaire(Request $request, Identification $identification): bool
    {
        return (int) $identification->controleur_id === (int) $request->user()->id;
    }

    private function rules(bool $creation): array
    {
        // En correction, photo et signature ne sont renvoyées que si elles ont changé
        $media = $creation ? 'nullable|string' : 'sometimes|nullable|string';

        return [
            'numero' => 'nullable|string|max:50',
            'producteur_id' => 'required|exists:producteurs,id',
            'superficie' => 'nullable|numeric|min:0',
            'campagne' => 'nullable|string|max:20',

            'culture_id' => 'nullable|exists:cultures,id',
            'village_id' => 'nullable|exists:villages,id',
            'organisation_id' => 'nullable|exists:organisation_paysannes,id',
            'village' => 'nullable|string',
            'organisation_paysanne' => 'nullable|string',
            'statut_producteur' => 'nullable|string',
            'nom_parcelle' => 'nullable|string',

            'participation_formations' => 'boolean',
            'production_parallele' => 'boolean',
            'diversite_biologique' => 'boolean',
            'gestion_dechets' => 'boolean',
            'emballage_non_conforme' => 'boolean',
            'rotation_cultures' => 'boolean',
            'isolement_parcelles' => 'boolean',
            'preparation_sol' => 'boolean',
            'fertilisation' => 'boolean',
            'semences' => 'boolean',
            'gestion_adventices' => 'boolean',
            'gestion_ravageurs' => 'boolean',
            'recolte' => 'boolean',
            'stockage' => 'boolean',

            'commentaire' => 'nullable|string',

            'date_preparation_sol' => 'nullable|string',
            'date_semis' => 'nullable|string',
            'date_sarclage_1' => 'nullable|string',
            'date_sarclage_2' => 'nullable|string',
            'date_fertilisation' => 'nullable|string',
            'date_recolte' => 'nullable|string',

            'arbres' => 'nullable|array',
            'niveau_pente' => 'nullable|string',
            'type_culture' => 'nullable|string',
            'a_cours_eau' => 'boolean',
            'maisons_environnantes' => 'boolean',
            'cultures_proximite' => 'nullable|string',
            'rencontre_avec' => 'nullable|string',
            'photo_parcelle' => $media,
            'signature_producteur' => $media,
            'coordonnees_polygon' => 'nullable|array',
            'historique' => 'nullable|array',
        ];
    }

    /** Conversion des dates (d/m/Y ou Y-m-d → Y-m-d). */
    private function normaliserDates(array $data): array
    {
        foreach (self::DATE_FIELDS as $field) {
            if (! empty($data[$field])) {
                try {
                    $data[$field] = \Carbon\Carbon::parse(str_replace('/', '-', $data[$field]))->format('Y-m-d');
                } catch (\Exception $e) {
                    $data[$field] = null;
                }
            }
        }
        return $data;
    }

    /** Champs de la parcelle dérivés de l'identification (création et corrections). */
    private function donneesParcelle(Identification $identification): array
    {
        return [
            'producteur_id' => $identification->producteur_id,
            'village_id' => $identification->village_id,
            'culture_id' => $identification->culture_id,
            'superficie' => $identification->superficie,
            'superficie_bio' => $identification->superficie,
            'niveau_pente' => $identification->niveau_pente ?: 'WITHOUT',
            'type_culture' => $identification->type_culture ?: 'SINGLE',
            // Colonnes NOT NULL côté parcelles : jamais null
            'a_cours_eau' => (bool) $identification->a_cours_eau,
            'maisons_proximite' => (bool) $identification->maisons_environnantes,
            'contour' => $identification->coordonnees_polygon,
        ];
    }
}
