<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;

use App\Models\Identification;
use App\Models\IdentificationValidation;
use App\Models\Producteur;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class IdentificationController extends Controller
{
    public function index(Request $request)
    {
        $identifications = Identification::with(['producteur', 'controleur'])
            ->when($request->campagne, fn($q, $v) => $q->where('campagne', $v))
            ->when($request->statut, fn($q, $v) => $q->where('statut', $v))
            ->latest('updated_at')
            ->paginate(20)
            ->withQueryString();

        $counts = Identification::when($request->campagne, fn($q, $v) => $q->where('campagne', $v))
            ->selectRaw('statut, COUNT(*) as total')
            ->groupBy('statut')
            ->pluck('total', 'statut');

        return view('identifications.index', compact('identifications', 'counts'));
    }

    public function create()
    {
        $producteurs = Producteur::actif()->orderBy('nom')->get();
        return view('identifications.create', compact('producteurs'));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'numero' => 'required|string|max:50',
            'producteur_id' => 'required|exists:producteurs,id',
            'superficie' => 'nullable|numeric|min:0',
            'campagne' => 'required|string|max:20',
            'approbation' => 'nullable|in:BIO,OK,DECLASSIFIED',
        ]);

        $data['controleur_id'] = auth()->id();

        Identification::create($data);
        return redirect()->route('identifications.index')->with('success', 'Identification créée.');
    }

    /**
     * Décision de l'admin sur une identification EN_ATTENTE : approuver, ou rejeter avec motif.
     * Un rejet renvoie l'identification au contrôleur, qui la voit dans l'application mobile.
     */
    public function approve(Identification $identification, Request $request)
    {
        $data = $request->validate([
            'statut' => 'required|in:APPROUVE,REJETE',
            'approbation' => 'nullable|in:BIO,OK,DECLASSIFIED',
            'motif_rejet' => 'nullable|required_if:statut,REJETE|string|min:5|max:2000',
        ], [
            'motif_rejet.required_if' => 'Indiquez le motif du rejet : le contrôleur en a besoin pour corriger.',
            'motif_rejet.min' => 'Le motif du rejet doit être plus précis (5 caractères minimum).',
        ]);

        if ($identification->statut !== Identification::EN_ATTENTE) {
            return redirect()->route('identifications.show', $identification)
                ->with('error', "Cette identification a déjà été traitée : aucune décision n'a été enregistrée.");
        }

        $rejet = $data['statut'] === Identification::REJETE;

        DB::transaction(function () use ($identification, $data, $rejet) {
            $identification->statut = $data['statut'];
            if (! $rejet) {
                $identification->approbation = $data['approbation'] ?? null;
            }
            $identification->motif_rejet = $rejet ? trim($data['motif_rejet']) : null;
            $identification->valide_par = auth()->id();
            $identification->valide_le = now();
            $identification->save();

            $identification->journaliser(
                $rejet ? IdentificationValidation::REJETEE : IdentificationValidation::APPROUVEE,
                auth()->id(),
                $rejet ? $identification->motif_rejet : null,
            );
        });

        $message = $rejet
            ? "Identification rejetée. Le contrôleur la verra dans son application avec le motif, pour la corriger."
            : "Identification approuvée.";

        return redirect()->route('identifications.index', ['statut' => Identification::EN_ATTENTE])
            ->with('success', $message);
    }

    public function show(Identification $identification)
    {
        $identification->load([
            'producteur' => fn ($q) => $q->withoutGlobalScopes(),
            'controleur', 'validateur', 'validations.user',
            'culture', 'villageRef', 'organisationRef' => fn ($q) => $q->withoutGlobalScopes(),
        ]);
        return view('identifications.show', compact('identification'));
    }

    public function edit(Identification $identification)
    {
        $producteurs = Producteur::actif()->orderBy('nom')->get();
        $cultures = \App\Models\Culture::orderBy('nom')->get();
        $villages = \App\Models\Village::orderBy('nom')->get();
        $organisations = \App\Models\OrganisationPaysanne::orderBy('nom')->get();
        return view('identifications.edit', compact('identification', 'producteurs', 'cultures', 'villages', 'organisations'));
    }

    public function update(Request $request, Identification $identification)
    {
        $data = $request->validate([
            'superficie' => 'nullable|numeric|min:0',
            'campagne' => 'required|string|max:20',
            // Le statut ne se change pas ici : uniquement via Approuver / Rejeter (motif obligatoire)
            'culture_id' => 'nullable|exists:cultures,id',
            'village_id' => 'nullable|exists:villages,id',
            'organisation_id' => 'nullable|exists:organisation_paysannes,id',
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
        ]);
        
        $identification->update($data);
        return redirect()->route('identifications.show', $identification)->with('success', 'Identification modifiée avec succès.');
    }

    public function destroy(Identification $identification)
    {
        $identification->delete();
        return redirect()->route('identifications.index')->with('success', 'Identification supprimée.');
    }
}
