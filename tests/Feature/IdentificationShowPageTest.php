<?php

namespace Tests\Feature;

use App\Models\Identification;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Page d'administration « Détails de l'identification » : libellés traduits,
 * village / organisation / culture liés, carte, pratiques, médias.
 */
class IdentificationShowPageTest extends TestCase
{
    use RefreshDatabase;

    public function test_la_page_detail_affiche_des_informations_lisibles(): void
    {
        $this->withoutVite();
        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = User::factory()->create(['est_actif' => true, 'name' => 'ADMIN']);
        $admin->assignRole('admin');
        $controleur = User::factory()->create(['est_actif' => true, 'name' => 'ANDRE']);
        $controleur->assignRole('controleur');

        $t = ['created_at' => now(), 'updated_at' => now()];
        $regionId = DB::table('regions')->insertGetId(['nom' => 'Plateaux'] + $t);
        $prefectureId = DB::table('prefectures')->insertGetId(['region_id' => $regionId, 'nom' => 'Kloto', 'code' => 'KL'] + $t);
        $cantonId = DB::table('cantons')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'nom' => 'Kpalimé'] + $t);
        $zoneId = DB::table('zones')->insertGetId(['nom' => 'Zone 1', 'mot_de_passe' => 'x'] + $t);
        $villageId = DB::table('villages')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'canton_id' => $cantonId, 'nom' => 'Agou'] + $t);
        $orgId = DB::table('organisation_paysannes')->insertGetId(['nom' => 'Coop Agou', 'zone_id' => $zoneId, 'village_id' => $villageId] + $t);
        $cultureId = DB::table('cultures')->insertGetId(['nom' => 'Cacao'] + $t);
        $producteurId = DB::table('producteurs')->insertGetId([
            'code' => 'P001', 'nom' => 'Amegah', 'prenom' => 'Kossi',
            'zone_id' => $zoneId, 'village_id' => $villageId, 'controleur_id' => $controleur->id,
        ] + $t);

        $identification = Identification::create([
            'numero' => 'ID-TEST', 'campagne' => '2026-2027', 'statut' => 'EN_ATTENTE',
            'producteur_id' => $producteurId, 'controleur_id' => $controleur->id,
            'village_id' => $villageId, 'organisation_id' => $orgId, 'culture_id' => $cultureId,
            'nom_parcelle' => 'Parcelle_27-04-2026', 'superficie' => 0.0123,
            'type_culture' => 'MIXED', 'niveau_pente' => 'LOW',
            'rotation_cultures' => true, 'production_parallele' => true,
            'date_semis' => '2026-03-01',
            'arbres' => [['nom' => 'Néré', 'nombre' => 3]],
            'historique' => [['annee' => 2025, 'cropLabel' => 'Maïs', 'chemicals' => ['Engrais NPK']]],
            'photo_parcelle' => 'data:image/jpeg;base64,PHOTO',
            'signature_producteur' => 'data:image/png;base64,SIGNATURE',
            'coordonnees_polygon' => [
                ['latitude' => 6.253857, 'longitude' => 1.037321],
                ['latitude' => 6.253942, 'longitude' => 1.037194],
                ['latitude' => 6.254044, 'longitude' => 1.037283],
                ['latitude' => 6.253929, 'longitude' => 1.037271],
            ],
        ]);

        $page = $this->actingAs($admin)->get(route('identifications.show', $identification))->assertOk();

        $page->assertSee('Parcelle_27-04-2026')
            ->assertSee('En attente de validation')
            ->assertSee('Culture mixte')          // et plus « MIXED »
            ->assertSee('Faible')                 // et plus « LOW »
            ->assertSee('Agou')                   // village lié (id), plus « — »
            ->assertSee('Coop Agou')              // organisation liée
            ->assertSee('Cacao')                  // culture à certifier
            ->assertSee('0,0123 ha')
            ->assertSee('Carte de la parcelle')
            ->assertSee('id="map"', false)
            ->assertSee('Afficher les coordonnées (4 points)')
            ->assertSee('01/03/2026')             // date de semis formatée
            ->assertSee('Néré')
            ->assertSee('Maïs · Engrais NPK')
            ->assertSee('data:image/jpeg;base64,PHOTO', false)
            ->assertSee('data:image/png;base64,SIGNATURE', false)
            ->assertSee('ident-alerte', false)    // production parallèle = point d'attention
            ->assertSee('Décision de validation')
            ->assertSee('id="ofca-dialogue"', false)   // boîte de dialogue du site
            ->assertSee('data-confirm-titre="Rejeter cette identification ?"', false)
            ->assertSee('id="motif-erreur"', false)  // motif manquant : message sous le champ
            ->assertDontSee('confirm(', false)       // plus de fenêtres du navigateur
            ->assertDontSee('alert(', false)
            ->assertDontSee('MIXED')
            ->assertDontSee('>LOW<', false);

        // Périmètre calculé (environ 52 m pour ce tracé)
        $this->assertMatchesRegularExpression('/\b(4\d|5\d|6\d) m\b/', $page->getContent());
    }
}
