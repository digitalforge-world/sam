<?php

namespace App\Http\Middleware;

use App\Models\Activite;
use App\Models\Arbre;
use App\Models\Controle;
use App\Models\Identification;
use App\Models\OrganisationPaysanne;
use App\Models\Parcelle;
use App\Models\Producteur;
use App\Models\Village;
use App\Support\QuestionnaireControle;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Inscrit dans le journal « Activité terrain » chaque envoi réussi de l'application
 * mobile (création, modification, suppression), pour que l'administration le voie.
 * Les lectures et les envois refusés (validation, accès) ne sont pas journalisés.
 * Une erreur du journal ne fait jamais échouer la requête du contrôleur.
 */
class JournaliserActiviteMobile
{
    private const RESSOURCES = [
        'controles' => ['controle', Controle::class],
        'identifications' => ['identification', Identification::class],
        'producteurs' => ['producteur', Producteur::class],
        'parcelles' => ['parcelle', Parcelle::class],
        'organisations' => ['organisation', OrganisationPaysanne::class],
        'arbres' => ['arbre', Arbre::class],
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (in_array($request->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)
            && $response->isSuccessful()
            && $request->user()) {
            try {
                $this->journaliser($request, $response);
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return $response;
    }

    private function journaliser(Request $request, Response $response): void
    {
        $user = $request->user();
        $route = $request->route();
        $uri = $route?->uri() ?? '';
        $methode = $request->method();
        $donnees = $response instanceof JsonResponse ? (array) $response->getData(true) : [];

        // Profil du contrôleur et villages (routes sans nom)
        $profil = match (true) {
            $uri === 'api/user' && $methode === 'PUT' => 'modification',
            $uri === 'api/user/password' => 'mot_de_passe',
            $uri === 'api/user/signature' && $methode === 'PUT' => 'signature',
            $uri === 'api/user/signature' && $methode === 'DELETE' => 'signature_suppression',
            default => null,
        };
        if ($profil) {
            Activite::journaliser($user, 'profil', $profil, $user->id, null);
            return;
        }
        if ($uri === 'api/villages' && $methode === 'POST') {
            $village = Village::find($donnees['village']['id'] ?? null);
            if ($village) {
                Activite::journaliser($user, 'village', 'creation', $village->id, $village->nom);
            }
            return;
        }

        // Ressources : api.controles.store, api.parcelles.update, api.arbres.destroy…
        if (! preg_match('/^api\.([a-z]+)\.(store|update|destroy)$/', (string) $route?->getName(), $m)
            || ! isset(self::RESSOURCES[$m[1]])) {
            return;
        }
        [$type, $classe] = self::RESSOURCES[$m[1]];

        $modele = match ($m[2]) {
            'store' => isset($donnees['id']) ? $classe::withoutGlobalScopes()->find($donnees['id']) : null,
            'update' => ($p = $this->modeleDeLaRoute($request)) ? ($p->fresh() ?? $p) : null,
            'destroy' => $this->modeleDeLaRoute($request),
        };
        if (! $modele) {
            return;
        }

        $action = match ($m[2]) {
            'store' => 'creation',
            // Le contrôleur ne peut modifier une identification que pour la corriger après un rejet
            'update' => $type === 'identification' ? 'renvoi' : 'modification',
            'destroy' => 'suppression',
        };

        [$libelle, $details] = $this->decrire($type, $modele);
        Activite::journaliser($user, $type, $action, $modele->getKey(), $libelle, $details);
    }

    private function modeleDeLaRoute(Request $request): ?Model
    {
        foreach ($request->route()?->parameters() ?? [] as $valeur) {
            if ($valeur instanceof Model) {
                return $valeur;
            }
        }

        return null;
    }

    /** @return array{0: ?string, 1: ?array} */
    private function decrire(string $type, Model $m): array
    {
        $producteur = function ($id) {
            $p = $id ? Producteur::withoutGlobalScopes()->find($id, ['id', 'nom', 'prenom']) : null;
            return $p ? trim($p->nom . ' ' . $p->prenom) : null;
        };
        $joindre = fn (array $parts) => implode(' · ', array_filter($parts, fn ($v) => $v !== null && $v !== ''));

        return match ($type) {
            'controle' => [
                $joindre([$m->numero, $producteur($m->producteur_id), $m->culture?->nom]),
                is_array($m->reponses_part1) ? ['non_conformites' => QuestionnaireControle::nonConformites($m->reponses_part1)] : null,
            ],
            'identification' => [$joindre([$m->numero, $m->nom_parcelle, $producteur($m->producteur_id)]), null],
            'producteur' => [$joindre([trim($m->nom . ' ' . $m->prenom), $m->code]), null],
            'parcelle' => [$joindre(['Parcelle ' . ($m->indice ?: '#' . $m->id), $producteur($m->producteur_id)]), null],
            'organisation' => [$m->nom, null],
            'arbre' => [
                $joindre([
                    ($m->nombre ? $m->nombre . ' ' : '') . ($m->culture?->nom ?? 'arbres'),
                    'parcelle ' . ($m->parcelle?->indice ?: '#' . $m->parcelle_id),
                ]),
                ['parcelle_id' => $m->parcelle_id],
            ],
            default => [null, null],
        };
    }
}
