<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Activite;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

/**
 * « Activité terrain » : ce que les contrôleurs ont envoyé depuis le mobile.
 */
class ActiviteController extends Controller
{
    public function index(Request $request)
    {
        if (! Schema::hasTable('activites')) {
            return view('activites.index', ['disponible' => false]);
        }

        $user = $request->user();
        // Repère « nouveau » calculé avant de tout marquer comme vu
        $vueAvant = (int) $user->activite_vue_id;

        $activites = Activite::with('acteur:id,name,prenom')
            ->when($request->filled('controleur'), fn ($q) => $q->where('user_id', $request->integer('controleur')))
            ->when(isset(Activite::TYPES[$request->input('type')]), fn ($q) => $q->where('type', $request->input('type')))
            ->latest('id')
            ->paginate(30)
            ->withQueryString();

        Activite::marquerVues($user);

        $controleurs = User::role('controleur')->orderBy('name')->get(['id', 'name', 'prenom']);

        return view('activites.index', [
            'disponible' => true,
            'activites' => $activites,
            'vueAvant' => $vueAvant,
            'controleurs' => $controleurs,
            'aujourdhui' => Activite::whereDate('created_at', today())->count(),
        ]);
    }

    /** « Tout marquer comme lu » depuis la cloche. */
    public function marquerVues(Request $request)
    {
        if (Schema::hasTable('activites')) {
            Activite::marquerVues($request->user());
        }

        return $request->expectsJson() ? response()->json(['non_vues' => 0]) : back();
    }

    /** Interrogé chaque minute par la cloche pour signaler les nouveaux envois. */
    public function compteur(Request $request)
    {
        $cloche = Activite::pourLaCloche($request->user());
        if (! $cloche['disponible']) {
            return response()->json(['disponible' => false, 'non_vues' => 0, 'dernier_id' => 0, 'nouvelles' => [], 'html' => '']);
        }

        $depuis = $request->integer('depuis');
        $nouvelles = $depuis > 0
            ? $cloche['recentes']->filter(fn ($a) => $a->id > $depuis && (int) $a->user_id !== (int) $request->user()->id)
                ->map(fn ($a) => ['texte' => trim($a->nomActeur() . ' ' . $a->phrase() . ' ' . $a->libelle), 'lien' => $a->lien()])
                ->values()
            : collect();

        return response()->json([
            'disponible' => true,
            'non_vues' => $cloche['non_vues'],
            'dernier_id' => (int) ($cloche['recentes']->first()?->id ?? 0),
            'nouvelles' => $nouvelles,
            'html' => view('activites._liste', ['activites' => $cloche['recentes'], 'vueAvant' => (int) $request->user()->activite_vue_id, 'compact' => true])->render(),
        ]);
    }
}
