<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OrganisationPaysanne;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class OrganisationPaysanneApiController extends Controller
{
    public function index(Request $request)
    {
        // Sans « controleur » : la liste ne révèle pas quel collègue a enregistré une organisation de la zone
        $query = OrganisationPaysanne::with(['zone', 'village']);
        
        // ISOLATION : Un contrôleur voit ses propres organisations OU celles de sa zone assignée
        if ($user = $request->user()) {
            $query->where(function($q) use ($user) {
                $q->where('controleur_id', $user->id);
                if ($user->zone_id) {
                    $q->orWhere('zone_id', $user->zone_id);
                }
            });
        }

        if ($request->has('zone_id')) {
            $query->where('zone_id', $request->zone_id);
        }
        if ($request->has('village_id')) {
            $query->where('village_id', $request->village_id);
        }
        if ($request->has('search')) {
            $query->where('nom', 'like', "%{$request->search}%");
        }

        if ($request->has('page')) {
            return response()->json($query->paginate(20));
        }
        return response()->json($query->get());
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'nom' => 'required|string|max:150',
            'zone_id' => 'required|exists:zones,id',
            'village_id' => 'required|exists:villages,id',
        ]);

        $validated['controleur_id'] = Auth::id();

        $op = OrganisationPaysanne::create($validated);
        return response()->json($op->load(['zone', 'village', 'controleur']), 201);
    }

    public function show(OrganisationPaysanne $organisation)
    {
        $user = Auth::user();
        // Même règle que la liste : ses propres organisations ou celles de sa zone
        $autorise = (int) $organisation->controleur_id === (int) $user->id
            || ($user->zone_id && (int) $organisation->zone_id === (int) $user->zone_id);
        if (! $autorise) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        // « Enregistrée par » n'est montré que si c'est lui : jamais le nom d'un collègue
        if ((int) $organisation->controleur_id === (int) $user->id) {
            $organisation->load('controleur:id,name,prenom');
        } else {
            $organisation->setRelation('controleur', null);
        }

        $organisation->load([
            'zone', 'village',
            // Seuls les producteurs du contrôleur (dont il peut ouvrir la fiche)
            'producteurs' => fn ($q) => $q->withoutGlobalScopes()
                ->where('controleur_id', $user->id)
                ->select('id', 'organisation_paysanne_id', 'code', 'nom', 'prenom', 'sexe', 'telephone', 'statut')
                ->orderBy('nom'),
        ]);
        $organisation->setAttribute('producteurs_total', $organisation->producteurs()->withoutGlobalScopes()->count());

        return response()->json($organisation);
    }

    public function update(Request $request, OrganisationPaysanne $organisation)
    {
        if ($organisation->controleur_id !== Auth::id()) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $validated = $request->validate([
            'nom' => 'sometimes|required|string|max:150',
            'zone_id' => 'sometimes|required|exists:zones,id',
            'village_id' => 'sometimes|required|exists:villages,id',
        ]);

        $organisation->update($validated);
        
        return response()->json($organisation->load(['zone', 'village', 'controleur']));
    }

    public function destroy(OrganisationPaysanne $organisation)
    {
        if ($organisation->controleur_id !== Auth::id()) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }
        $organisation->delete();
        return response()->json(null, 204);
    }
}
