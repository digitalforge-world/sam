<?php

namespace Tests\Feature;

use App\Models\Identification;
use App\Models\Parcelle;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Circuit : contrôleur soumet → admin rejette avec motif → contrôleur voit le motif,
 * corrige et renvoie → admin approuve → plus aucune modification possible.
 */
class IdentificationValidationWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;
    private User $controleur;
    private User $autreControleur;
    private int $producteurId;
    private int $villageId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed(RolesAndPermissionsSeeder::class);

        $this->admin = User::factory()->create(['est_actif' => true]);
        $this->admin->assignRole('admin');
        $this->controleur = User::factory()->create(['est_actif' => true]);
        $this->controleur->assignRole('controleur');
        $this->autreControleur = User::factory()->create(['est_actif' => true]);
        $this->autreControleur->assignRole('controleur');

        $t = ['created_at' => now(), 'updated_at' => now()];
        $regionId = DB::table('regions')->insertGetId(['nom' => 'Plateaux'] + $t);
        $prefectureId = DB::table('prefectures')->insertGetId(['region_id' => $regionId, 'nom' => 'Kloto', 'code' => 'KL'] + $t);
        $cantonId = DB::table('cantons')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'nom' => 'Kpalimé'] + $t);
        $zoneId = DB::table('zones')->insertGetId(['nom' => 'Zone 1', 'mot_de_passe' => 'x'] + $t);
        $this->villageId = DB::table('villages')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'canton_id' => $cantonId, 'nom' => 'Agou'] + $t);
        $this->producteurId = DB::table('producteurs')->insertGetId([
            'code' => 'P001', 'nom' => 'Amegah', 'prenom' => 'Kossi',
            'zone_id' => $zoneId, 'village_id' => $this->villageId, 'controleur_id' => $this->controleur->id,
        ] + $t);
    }

    private function payload(array $override = []): array
    {
        return array_merge([
            'producteur_id' => $this->producteurId,
            'village_id' => $this->villageId,
            'nom_parcelle' => 'Parcelle cacao',
            'superficie' => 0.2816,
            'commentaire' => 'Commentaire du contrôleur sur le terrain',
            'date_semis' => '2026-03-01',
            'a_cours_eau' => false,
            'maisons_environnantes' => true,
            'photo_parcelle' => 'data:image/jpeg;base64,PHOTO_ORIGINALE',
            'signature_producteur' => 'data:image/png;base64,SIGNATURE',
            'coordonnees_polygon' => [
                ['latitude' => 6.90, 'longitude' => 0.63],
                ['latitude' => 6.901, 'longitude' => 0.63],
                ['latitude' => 6.901, 'longitude' => 0.631],
            ],
        ], $override);
    }

    private function soumettre(): Identification
    {
        Sanctum::actingAs($this->controleur);
        $this->postJson('/api/identifications', $this->payload())->assertCreated();
        return Identification::latest('id')->firstOrFail();
    }

    public function test_circuit_complet_rejet_correction_approbation(): void
    {
        // 1. Soumission par le contrôleur
        $identification = $this->soumettre();
        $this->assertSame('EN_ATTENTE', $identification->statut);
        $this->assertSame(1, $identification->soumissions);
        $this->assertNotNull($identification->parcelle_id, 'La parcelle créée doit être liée');
        $this->assertSame(['SOUMISE'], $identification->validations->pluck('action')->all());

        // Le contrôleur ne peut pas modifier une identification en cours de validation
        $this->putJson("/api/identifications/{$identification->id}", $this->payload())->assertStatus(409);

        // 2. Rejet sans motif : refusé
        $this->actingAs($this->admin)
            ->patch(route('identifications.approve', $identification), ['statut' => 'REJETE', 'motif_rejet' => ''])
            ->assertSessionHasErrors('motif_rejet');
        $this->assertSame('EN_ATTENTE', $identification->fresh()->statut);

        // 3. Rejet avec motif
        $motif = 'Le tracé GPS ne couvre pas la partie nord de la parcelle.';
        $this->actingAs($this->admin)
            ->patch(route('identifications.approve', $identification), ['statut' => 'REJETE', 'motif_rejet' => $motif])
            ->assertRedirect();
        $identification->refresh();
        $this->assertSame('REJETE', $identification->statut);
        $this->assertSame($motif, $identification->motif_rejet);
        $this->assertSame($this->admin->id, (int) $identification->valide_par);
        $this->assertSame('Commentaire du contrôleur sur le terrain', $identification->commentaire, "L'avis de l'admin ne doit pas écraser le commentaire terrain");

        // 4. Le contrôleur voit le rejet et son motif dans la liste (sans les photos base64)
        Sanctum::actingAs($this->controleur);
        $liste = $this->getJson('/api/identifications')->assertOk();
        $liste->assertJsonPath('counts.REJETE', 1)
            ->assertJsonPath('counts.EN_ATTENTE', 0)
            ->assertJsonPath('data.0.motif_rejet', $motif)
            ->assertJsonPath('data.0.producteur.nom', 'Amegah');
        $this->assertArrayNotHasKey('photo_parcelle', $liste->json('data.0'));
        $this->getJson('/api/identifications?statut=APPROUVE')->assertJsonCount(0, 'data');

        $detail = $this->getJson("/api/identifications/{$identification->id}")->assertOk();
        $detail->assertJsonPath('validations.1.action', 'REJETEE')
            ->assertJsonPath('validations.1.motif', $motif);

        // 5. Correction et renvoi (sans renvoyer la photo : elle doit être conservée)
        $corrige = $this->payload([
            'superficie' => 0.3500,
            'coordonnees_polygon' => [
                ['latitude' => 6.90, 'longitude' => 0.63],
                ['latitude' => 6.902, 'longitude' => 0.63],
                ['latitude' => 6.902, 'longitude' => 0.631],
                ['latitude' => 6.90, 'longitude' => 0.631],
            ],
            'statut' => 'APPROUVE', // tentative d'auto-approbation : doit être ignorée
        ]);
        unset($corrige['photo_parcelle'], $corrige['signature_producteur']);
        $this->putJson("/api/identifications/{$identification->id}", $corrige)
            ->assertOk()
            ->assertJsonPath('statut', 'EN_ATTENTE')
            ->assertJsonPath('soumissions', 2);

        $identification->refresh();
        $this->assertSame('EN_ATTENTE', $identification->statut);
        $this->assertEquals(0.35, (float) $identification->superficie);
        $this->assertSame('data:image/jpeg;base64,PHOTO_ORIGINALE', $identification->photo_parcelle);
        $this->assertNotNull($identification->resoumis_le);
        $this->assertNull($identification->valide_par);

        $parcelle = Parcelle::find($identification->parcelle_id);
        $this->assertEquals(0.35, (float) $parcelle->superficie, 'La parcelle liée doit suivre la correction');
        $this->assertCount(4, $parcelle->contour);

        // 6. L'admin voit que c'est une correction, avec le motif précédent
        $this->actingAs($this->admin)
            ->get(route('identifications.show', $identification))
            ->assertOk()
            ->assertSee('Correction reçue')
            ->assertSee($motif);

        // 7. Approbation
        $this->actingAs($this->admin)
            ->patch(route('identifications.approve', $identification), ['statut' => 'APPROUVE', 'approbation' => 'BIO'])
            ->assertRedirect();
        $identification->refresh();
        $this->assertSame('APPROUVE', $identification->statut);
        $this->assertSame('BIO', $identification->approbation);
        $this->assertNull($identification->motif_rejet);
        $this->assertSame(['SOUMISE', 'REJETEE', 'RESOUMISE', 'APPROUVEE'], $identification->validations()->pluck('action')->all());

        // 8. Une identification approuvée est figée
        Sanctum::actingAs($this->controleur);
        $this->putJson("/api/identifications/{$identification->id}", $this->payload())->assertStatus(409);

        // Une seconde décision est refusée
        $this->actingAs($this->admin)
            ->patch(route('identifications.approve', $identification), ['statut' => 'REJETE', 'motif_rejet' => 'Trop tard pour rejeter'])
            ->assertSessionHas('error');
        $this->assertSame('APPROUVE', $identification->fresh()->statut);
    }

    public function test_un_controleur_ne_voit_ni_ne_modifie_les_identifications_des_autres(): void
    {
        $identification = $this->soumettre();
        $identification->forceFill(['statut' => 'REJETE', 'motif_rejet' => 'x'])->save();

        Sanctum::actingAs($this->autreControleur);
        $this->getJson('/api/identifications')->assertOk()->assertJsonCount(0, 'data')->assertJsonPath('counts.REJETE', 0);
        $this->getJson("/api/identifications/{$identification->id}")->assertForbidden();
        $this->putJson("/api/identifications/{$identification->id}", $this->payload())->assertForbidden();
    }

    public function test_pages_admin_liste_et_edition(): void
    {
        $identification = $this->soumettre();

        $this->actingAs($this->admin)
            ->get(route('identifications.index'))
            ->assertOk()
            ->assertSee('À valider');

        $this->actingAs($this->admin)
            ->get(route('identifications.edit', $identification))
            ->assertOk()
            ->assertSee('page de détail')
            ->assertDontSee('name="statut"', false);

        // Le formulaire d'édition admin ne peut plus changer le statut (passe par Approuver / Rejeter)
        $this->actingAs($this->admin)
            ->put(route('identifications.update', $identification), [
                'campagne' => $identification->campagne,
                'statut' => 'REJETE',
            ])
            ->assertRedirect();
        $this->assertSame('EN_ATTENTE', $identification->fresh()->statut);
    }
}
