<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Region;
use App\Models\Prefecture;
use App\Models\Canton;
use App\Models\Village;
use App\Models\Zone;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class LocationController extends Controller
{
    public function regions()
    {
        return response()->json(Region::all());
    }

    public function prefectures(Request $request)
    {
        $query = Prefecture::query();
        if ($request->has('region_id')) {
            $query->where('region_id', $request->region_id);
        }
        return response()->json($query->get());
    }

    public function communes(Request $request)
    {
        $query = \App\Models\Commune::query();
        if ($request->has('region_id')) {
            $query->where('region_id', $request->region_id);
        }
        if ($request->has('prefecture_id')) {
            $query->where('prefecture_id', $request->prefecture_id);
        }
        return response()->json($query->get());
    }

    public function cantons(Request $request)
    {
        $query = Canton::query();
        if ($request->has('prefecture_id')) {
            $query->where('prefecture_id', $request->prefecture_id);
        }
        return response()->json($query->get());
    }

    public function villages(Request $request)
    {
        $query = Village::query();
        if ($request->has('canton_id')) {
            $query->where('canton_id', $request->canton_id);
        }

        // ISOLATION : Un contrôleur ne voit que ses propres villages
        if ($request->user()) {
            $query->where('controleur_id', $request->user()->id);
        }

        // Canton et préfecture sont affichés dans la liste mobile
        return response()->json($query->with(['canton:id,nom', 'prefecture:id,nom'])->orderBy('nom')->get());
    }

    /**
     * Fiche d'un village (mobile) : localisation, organisations et producteurs du contrôleur.
     */
    public function village(Request $request, Village $village)
    {
        $user = $request->user();
        if ((int) $village->controleur_id !== (int) $user->id) {
            return response()->json(['message' => 'Accès refusé.'], 403);
        }

        $village->load([
            'region:id,nom', 'prefecture:id,nom', 'commune:id,nom', 'canton:id,nom',
            'producteurs' => fn ($q) => $q->withoutGlobalScopes()
                ->where('controleur_id', $user->id)
                ->select('id', 'village_id', 'code', 'nom', 'prenom', 'sexe', 'telephone', 'statut')
                ->orderBy('nom'),
        ]);

        $organisations = \App\Models\OrganisationPaysanne::where('village_id', $village->id)
            ->where(function ($q) use ($user) {
                $q->where('controleur_id', $user->id);
                if ($user->zone_id) {
                    $q->orWhere('zone_id', $user->zone_id);
                }
            })
            ->select('id', 'nom', 'village_id', 'zone_id')
            ->orderBy('nom')
            ->get();

        return response()->json(array_merge($village->toArray(), [
            'organisations' => $organisations,
            'producteurs_total' => $village->producteurs()->withoutGlobalScopes()->count(),
        ]));
    }

    /**
     * Store a newly created village.
     */
    public function store_village(Request $request)
    {
        $hasCommunesTable = Schema::hasTable('communes');

        $rules = [
            'region_id'    => 'required|exists:regions,id',
            'prefecture_id' => 'required|exists:prefectures,id',
            'canton_id'    => 'required|exists:cantons,id',
            'nom'          => 'required|string|max:255',
        ];

        if ($hasCommunesTable) {
            $rules['commune_id'] = 'nullable|exists:communes,id';
        }

        $request->validate($rules);

        $villageData = [
            'region_id'     => $request->region_id,
            'prefecture_id'  => $request->prefecture_id,
            'canton_id'     => $request->canton_id,
            'nom'           => $request->nom,
            'zone'          => $request->zone ?? null,
            'controleur_id' => $request->user()?->id, // ISOLATION : On enregistre le créateur
        ];

        if ($hasCommunesTable && $request->filled('commune_id')) {
            // Uniquement si la colonne existe (evite erreur si migration pas faite)
            if (Schema::hasColumn('villages', 'commune_id')) {
                $villageData['commune_id'] = $request->commune_id;
            }
        }

        $village = Village::create($villageData);

        return response()->json([
            'message' => 'Village créé avec succès',
            'village' => $village
        ], 201);
    }

    public function zones()
    {
        // Don't send passwords in the Zone model, it's already hidden in the model
        return response()->json(Zone::all());
    }
}
