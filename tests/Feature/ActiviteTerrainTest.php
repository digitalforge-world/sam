<?php

namespace Tests\Feature;

use App\Models\Activite;
use App\Models\Arbre;
use App\Models\Controle;
use App\Models\Parcelle;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Ce que les contrôleurs envoient depuis le mobile arrive chez l'administration :
 * journal « Activité terrain » + cloche, et fiche complète du contrôle interne.
 */
class ActiviteTerrainTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $controleur;
    private int $villageId;
    private int $producteurId;
    private int $cultureId;
    private int $parcelleId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(RolesAndPermissionsSeeder::class);
        $t = ['created_at' => now(), 'updated_at' => now()];

        $zoneId = DB::table('zones')->insertGetId(['nom' => 'Zone 1', 'mot_de_passe' => 'x'] + $t);
        $this->admin = User::factory()->create(['est_actif' => true]);
        $this->admin->assignRole('admin');
        $this->controleur = User::factory()->create(['name' => 'ALDEN', 'prenom' => 'Yao', 'est_actif' => true, 'zone_id' => $zoneId]);
        $this->controleur->assignRole('controleur');

        $regionId = DB::table('regions')->insertGetId(['nom' => 'Plateaux'] + $t);
        $prefectureId = DB::table('prefectures')->insertGetId(['region_id' => $regionId, 'nom' => 'Kloto', 'code' => 'KL'] + $t);
        $cantonId = DB::table('cantons')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'nom' => 'Kpalimé'] + $t);
        $this->villageId = DB::table('villages')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'canton_id' => $cantonId, 'nom' => 'Agou'] + $t);
        $this->producteurId = DB::table('producteurs')->insertGetId([
            'code' => 'P001', 'nom' => 'SAM', 'prenom' => 'TOGO', 'zone_id' => $zoneId,
            'village_id' => $this->villageId, 'controleur_id' => $this->controleur->id,
        ] + $t);
        $this->cultureId = DB::table('cultures')->insertGetId(['nom' => 'Ananas'] + $t);
        $this->parcelleId = Parcelle::create(['producteur_id' => $this->producteurId, 'superficie' => 25])->id;
    }

    /** Le questionnaire tel que l'envoie le mobile : 13 points, le point 2 non conforme. */
    private function payloadControle(): array
    {
        $part1 = array_fill(0, 13, ['conforme' => true, 'commentaire' => '']);
        $part2 = array_fill(0, 13, ['action' => '', 'responsable' => '', 'delai' => '0', 'besoinSuivi' => false]);
        $part1[1] = ['conforme' => false, 'commentaire' => "Pas de zone tampon\nLargeur de la zone tampon insuffisante"];
        $part2[1] = ['action' => 'Installer la zone tampon d’au moins 3m d’ici une semaine', 'responsable' => "Producteur\nA2C", 'delai' => '7', 'besoinSuivi' => true];
        $part1[5] = ['conforme' => true, 'commentaire' => "Présence d'arbre sur la parcelle ou environnant"];

        return [
            'producteur_id' => $this->producteurId,
            'parcelle_id' => $this->parcelleId,
            'culture_id' => $this->cultureId,
            'village_id' => $this->villageId,
            'superficie_bio' => 20,
            'reponses_part1' => $part1,
            'reponses_part2' => $part2,
            'autres_cultures' => [[
                'id' => '1', 'culture_id' => $this->cultureId, 'culture_label' => 'Maïs', 'superficie' => 0.5,
                'commentaires' => ['Utilisation d’herbicide sur la parcelle'],
            ]],
            'signature' => 'data:image/png;base64,SIGNATURE_PRODUCTEUR',
        ];
    }

    public function test_un_controle_envoye_du_mobile_arrive_complet_chez_l_admin(): void
    {
        Sanctum::actingAs($this->controleur);
        $id = $this->postJson('/api/controles', $this->payloadControle())->assertCreated()->json('id');
        $controle = Controle::findOrFail($id);

        // Journal : une entrée, avec le nombre de non-conformités
        $activite = Activite::sole();
        $this->assertSame('controle', $activite->type);
        $this->assertSame('creation', $activite->action);
        $this->assertSame($this->controleur->id, (int) $activite->user_id);
        $this->assertSame($id, (int) $activite->sujet_id);
        $this->assertSame(1, $activite->details['non_conformites']);
        $this->assertStringContainsString($controle->numero, $activite->libelle);
        $this->assertStringContainsString('SAM TOGO', $activite->libelle);

        // Fiche admin : tout ce que le contrôleur a renseigné
        $this->actingAs($this->admin)
            ->get(route('controles.show', $controle))
            ->assertOk()
            ->assertSee('1 non-conformité relevée')
            ->assertSee('12 / 13')
            ->assertSee('Zone tampon')
            ->assertSee('Pas de zone tampon')
            ->assertSee('Largeur de la zone tampon insuffisante')
            ->assertSee("Présence d'arbre sur la parcelle ou environnant")
            ->assertSee('Installer la zone tampon d’au moins 3m d’ici une semaine')
            ->assertSee('A2C')
            ->assertSee('7 jours')
            ->assertSee('Maïs')
            ->assertSee('Utilisation d’herbicide sur la parcelle')
            ->assertSee('data:image/png;base64,SIGNATURE_PRODUCTEUR', false)
            ->assertSee('Campagne ' . $controle->campagne)
            ->assertSee('25 ha') // superficie reprise de la parcelle
            ->assertSee('20 ha')
            ->assertSee('ALDEN Yao');

        // Cloche : 1 nouvelle activité, puis 0 après la visite du journal
        $this->actingAs($this->admin)->getJson(route('activites.compteur'))
            ->assertOk()->assertJsonPath('non_vues', 1);
        $this->actingAs($this->admin)->get(route('activites.index'))
            ->assertOk()
            ->assertSee('a réalisé le contrôle interne')
            ->assertSee('1 non-conformité')
            ->assertSee(route('controles.show', $controle), false);
        $this->actingAs($this->admin)->getJson(route('activites.compteur'))
            ->assertOk()->assertJsonPath('non_vues', 0);
    }

    public function test_la_cloche_signale_les_nouveaux_envois_et_tout_marquer_comme_lu(): void
    {
        $this->actingAs($this->admin)->getJson(route('activites.compteur'))->assertJsonPath('non_vues', 0);

        Sanctum::actingAs($this->controleur);
        $this->postJson('/api/controles', $this->payloadControle())->assertCreated();

        $reponse = $this->actingAs($this->admin)->getJson(route('activites.compteur', ['depuis' => 0]))->assertOk();
        $dernier = $reponse->json('dernier_id');
        $this->assertSame(1, $reponse->json('non_vues'));

        Sanctum::actingAs($this->controleur);
        $this->putJson('/api/user/signature', ['signature' => 'data:image/png;base64,SIG'])->assertOk();

        $this->actingAs($this->admin)->getJson(route('activites.compteur', ['depuis' => $dernier]))
            ->assertOk()
            ->assertJsonPath('non_vues', 2)
            ->assertJsonCount(1, 'nouvelles')
            ->assertJsonPath('nouvelles.0.texte', 'ALDEN Yao a enregistré sa signature');

        // La page admin affiche la cloche avec le compteur
        $this->actingAs($this->admin)->get(route('controles.index'))
            ->assertOk()->assertSee('id="cloche-badge"', false)->assertSee('Activité terrain');

        $this->actingAs($this->admin)->postJson(route('activites.vues'))->assertOk();
        $this->actingAs($this->admin)->getJson(route('activites.compteur'))->assertJsonPath('non_vues', 0);
    }

    public function test_chaque_type_d_envoi_est_journalise(): void
    {
        Sanctum::actingAs($this->controleur);

        $this->postJson('/api/producteurs', ['nom' => 'Kodjo', 'prenom' => 'Ama', 'village_id' => $this->villageId])->assertCreated();
        $this->putJson("/api/parcelles/{$this->parcelleId}", ['superficie' => 3])->assertOk();
        $arbre = Arbre::create(['parcelle_id' => $this->parcelleId, 'culture_id' => $this->cultureId, 'nombre' => 4]);
        $this->deleteJson("/api/arbres/{$arbre->id}")->assertNoContent();

        $faits = Activite::orderBy('id')->get()->map(fn ($a) => "{$a->type}.{$a->action}")->all();
        $this->assertSame(['producteur.creation', 'parcelle.modification', 'arbre.suppression'], $faits);

        $suppression = Activite::where('type', 'arbre')->sole();
        $this->assertNull($suppression->lien(), 'Un élément supprimé n\'a plus de page');
        $this->assertStringContainsString('4 Ananas', $suppression->libelle);
        $this->assertNotNull(Activite::where('type', 'parcelle')->sole()->lien());
    }

    public function test_les_lectures_et_les_envois_refuses_ne_sont_pas_journalises(): void
    {
        Sanctum::actingAs($this->controleur);
        $sansParcelle = $this->payloadControle();
        unset($sansParcelle['parcelle_id']);

        $this->postJson('/api/controles', $sansParcelle)->assertStatus(422);
        $this->getJson('/api/controles')->assertOk();
        $this->getJson("/api/parcelles/{$this->parcelleId}")->assertOk();

        $this->assertSame(0, Activite::count());
    }

    public function test_sans_la_table_du_journal_rien_ne_plante(): void
    {
        // Cas d'un serveur où la migration n'a pas encore été lancée
        Schema::drop('activites');

        Sanctum::actingAs($this->controleur);
        $this->postJson('/api/controles', $this->payloadControle())->assertCreated();

        $this->actingAs($this->admin)->get(route('controles.index'))->assertOk();
        $this->actingAs($this->admin)->get(route('activites.index'))->assertOk()->assertSee('php artisan migrate --force');
        $this->actingAs($this->admin)->getJson(route('activites.compteur'))->assertOk()->assertJsonPath('disponible', false);
    }

    public function test_routes_en_cache_perimees_l_administration_reste_accessible(): void
    {
        // Serveur qui sert une ancienne liste de routes en cache : les routes du journal n'existent pas
        $routes = new \Illuminate\Routing\RouteCollection;
        foreach (app('router')->getRoutes() as $route) {
            if (! str_starts_with((string) $route->getName(), 'activites.')) {
                $routes->add($route);
            }
        }
        app('router')->setRoutes($routes);
        app('url')->setRoutes($routes);

        $this->actingAs($this->admin)->get(route('controles.index'))
            ->assertOk()
            ->assertDontSee('id="cloche"', false)
            ->assertDontSee('Activité terrain');
    }

    public function test_la_migration_reprend_les_controles_deja_envoyes(): void
    {
        Sanctum::actingAs($this->controleur);
        $id = $this->postJson('/api/controles', $this->payloadControle())->assertCreated()->json('id');

        $migration = require database_path('migrations/2026_12_23_000001_create_activites_table.php');
        $migration->down();
        $migration->up();

        $repris = Activite::sole();
        $this->assertSame(['controle', 'creation', $id, 1], [$repris->type, $repris->action, (int) $repris->sujet_id, $repris->details['non_conformites']]);
        $this->assertStringContainsString('SAM TOGO · Ananas', $repris->libelle);
        // L'historique repris est marqué comme déjà vu : pas de fausse alerte
        $this->actingAs($this->admin->fresh())->getJson(route('activites.compteur'))->assertJsonPath('non_vues', 0);
    }

    public function test_controle_sans_questionnaire(): void
    {
        $controle = Controle::create([
            'numero' => 'CTRL-WEB', 'producteur_id' => $this->producteurId, 'parcelle_id' => $this->parcelleId,
            'culture_id' => $this->cultureId, 'campagne' => '2026-2027', 'controleur_id' => $this->admin->id,
        ]);

        $this->actingAs($this->admin)->get(route('controles.show', $controle))
            ->assertOk()
            ->assertSee('Questionnaire non transmis')
            ->assertSee("Le producteur n'a pas signé.", false); // texte fixe de la vue, non échappé
    }
}
