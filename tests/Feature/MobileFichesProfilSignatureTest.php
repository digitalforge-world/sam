<?php

namespace Tests\Feature;

use App\Models\Controle;
use App\Models\Parcelle;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * API utilisée par les nouvelles fiches mobiles (village, organisation, producteur,
 * contrôle), le profil (infos + mot de passe) et la signature du contrôleur.
 */
class MobileFichesProfilSignatureTest extends TestCase
{
    use RefreshDatabase;

    private User $controleur;
    private User $collegue;      // même zone
    private User $autreZone;     // autre zone
    private int $zoneId;
    private int $villageId;
    private int $producteurId;
    private int $orgCollegueId;
    private int $cultureId;
    private int $parcelleId;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
        $t = ['created_at' => now(), 'updated_at' => now()];

        $this->zoneId = DB::table('zones')->insertGetId(['nom' => 'Zone A', 'mot_de_passe' => 'x'] + $t);
        $zoneB = DB::table('zones')->insertGetId(['nom' => 'Zone B', 'mot_de_passe' => 'x'] + $t);

        $this->controleur = User::factory()->create(['est_actif' => true, 'zone_id' => $this->zoneId, 'password' => 'ancien-mdp-123']);
        $this->collegue = User::factory()->create(['est_actif' => true, 'zone_id' => $this->zoneId]);
        $this->autreZone = User::factory()->create(['est_actif' => true, 'zone_id' => $zoneB]);
        foreach ([$this->controleur, $this->collegue, $this->autreZone] as $u) {
            $u->assignRole('controleur');
        }

        $regionId = DB::table('regions')->insertGetId(['nom' => 'Plateaux'] + $t);
        $prefectureId = DB::table('prefectures')->insertGetId(['region_id' => $regionId, 'nom' => 'Kloto', 'code' => 'KL'] + $t);
        $cantonId = DB::table('cantons')->insertGetId(['region_id' => $regionId, 'prefecture_id' => $prefectureId, 'nom' => 'Kpalimé'] + $t);
        $this->villageId = DB::table('villages')->insertGetId([
            'region_id' => $regionId, 'prefecture_id' => $prefectureId, 'canton_id' => $cantonId,
            'nom' => 'Agou', 'controleur_id' => $this->controleur->id,
        ] + $t);

        // Organisation créée par un collègue de la même zone
        $this->orgCollegueId = DB::table('organisation_paysannes')->insertGetId([
            'nom' => 'Coop Agou', 'zone_id' => $this->zoneId, 'village_id' => $this->villageId, 'controleur_id' => $this->collegue->id,
        ] + $t);

        $this->producteurId = DB::table('producteurs')->insertGetId([
            'code' => 'P001', 'nom' => 'Amegah', 'prenom' => 'Kossi', 'zone_id' => $this->zoneId,
            'village_id' => $this->villageId, 'organisation_paysanne_id' => $this->orgCollegueId,
            'controleur_id' => $this->controleur->id,
        ] + $t);
        // Producteur du collègue, dans la même organisation : ne doit pas apparaître dans les fiches du contrôleur
        DB::table('producteurs')->insert([
            'code' => 'P002', 'nom' => 'Kodjo', 'prenom' => 'Ama', 'zone_id' => $this->zoneId,
            'village_id' => $this->villageId, 'organisation_paysanne_id' => $this->orgCollegueId,
            'controleur_id' => $this->collegue->id,
        ] + $t);

        $this->cultureId = DB::table('cultures')->insertGetId(['nom' => 'Cacao'] + $t);
        $this->parcelleId = Parcelle::create(['producteur_id' => $this->producteurId, 'superficie' => 1.2])->id;
    }

    // ── Profil ────────────────────────────────────────────────

    public function test_le_controleur_modifie_son_profil(): void
    {
        Sanctum::actingAs($this->controleur);

        $this->putJson('/api/user', ['name' => 'Mensah', 'prenom' => 'Yao', 'email' => 'yao@ofca.tg'])
            ->assertOk()
            ->assertJsonPath('user.name', 'Mensah')
            ->assertJsonPath('user.email', 'yao@ofca.tg');

        $this->putJson('/api/user', ['name' => 'Mensah', 'email' => $this->collegue->email])
            ->assertStatus(422)
            ->assertJsonValidationErrors('email');
    }

    public function test_le_controleur_change_son_mot_de_passe(): void
    {
        $autreAppareil = $this->controleur->createToken('autre-telephone');
        $token = $this->controleur->createToken('ce-telephone')->plainTextToken;
        $headers = ['Authorization' => "Bearer $token"];

        $this->putJson('/api/user/password', [
            'current_password' => 'faux', 'password' => 'nouveau-mdp-456', 'password_confirmation' => 'nouveau-mdp-456',
        ], $headers)->assertStatus(422)->assertJsonValidationErrors('current_password');

        $this->putJson('/api/user/password', [
            'current_password' => 'ancien-mdp-123', 'password' => 'court', 'password_confirmation' => 'court',
        ], $headers)->assertStatus(422)->assertJsonValidationErrors('password');

        $this->putJson('/api/user/password', [
            'current_password' => 'ancien-mdp-123', 'password' => 'nouveau-mdp-456', 'password_confirmation' => 'nouveau-mdp-456',
        ], $headers)->assertOk();

        $this->assertTrue(Hash::check('nouveau-mdp-456', $this->controleur->fresh()->password));
        $this->assertNull($autreAppareil->accessToken->fresh(), 'Les autres appareils doivent être déconnectés');
        $this->assertSame(1, $this->controleur->tokens()->count(), 'La session en cours reste active');
    }

    // ── Signature ─────────────────────────────────────────────

    public function test_le_controleur_signe_modifie_et_supprime_sa_signature(): void
    {
        Sanctum::actingAs($this->controleur);

        $this->getJson('/api/user/signature')->assertOk()->assertJsonPath('signature', null);
        $this->putJson('/api/user/signature', ['signature' => 'pas une image'])->assertStatus(422);

        $sig = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
        $this->putJson('/api/user/signature', ['signature' => $sig])->assertOk();
        $this->getJson('/api/user/signature')->assertJsonPath('signature', $sig);

        // La signature n'alourdit pas /api/user ni la réponse de connexion
        $this->assertArrayNotHasKey('signature', $this->getJson('/api/user')->json('user'));

        $this->deleteJson('/api/user/signature')->assertOk();
        $this->assertNull($this->controleur->fresh()->signature);
    }

    // ── Fiches ────────────────────────────────────────────────

    public function test_fiche_village(): void
    {
        Sanctum::actingAs($this->controleur);

        $this->getJson('/api/villages')->assertOk()->assertJsonPath('0.canton.nom', 'Kpalimé');

        $this->getJson("/api/villages/{$this->villageId}")
            ->assertOk()
            ->assertJsonPath('nom', 'Agou')
            ->assertJsonPath('prefecture.nom', 'Kloto')
            ->assertJsonPath('organisations.0.nom', 'Coop Agou')
            ->assertJsonCount(1, 'producteurs')
            ->assertJsonPath('producteurs.0.nom', 'Amegah')
            ->assertJsonPath('producteurs_total', 2);

        Sanctum::actingAs($this->autreZone);
        $this->getJson("/api/villages/{$this->villageId}")->assertForbidden();
    }

    public function test_fiche_organisation_visible_dans_la_zone(): void
    {
        Sanctum::actingAs($this->controleur); // l'organisation est celle d'un collègue de la même zone
        $this->getJson("/api/organisations/{$this->orgCollegueId}")
            ->assertOk()
            ->assertJsonPath('nom', 'Coop Agou')
            ->assertJsonCount(1, 'producteurs')
            ->assertJsonPath('producteurs_total', 2);

        // Autre zone : invisible (le filtre de zone du modèle renvoie 404) ou refusé (403)
        Sanctum::actingAs($this->autreZone);
        $status = $this->getJson("/api/organisations/{$this->orgCollegueId}")->status();
        $this->assertContains($status, [403, 404]);
    }

    public function test_controle_enregistre_le_questionnaire_et_la_fiche_le_restitue(): void
    {
        Sanctum::actingAs($this->controleur);
        $payload = [
            'producteur_id' => $this->producteurId,
            'parcelle_id' => $this->parcelleId,
            'culture_id' => $this->cultureId,
            'village_id' => $this->villageId,
            'organisation_id' => $this->orgCollegueId,
            'superficie_bio' => 1.1,
            'reponses_part1' => [['conforme' => true, 'commentaire' => 'RAS'], ['conforme' => false, 'commentaire' => 'Pas de zone tampon']],
            'reponses_part2' => [['action' => '', 'responsable' => '', 'delai' => '0', 'besoinSuivi' => false]],
            'autres_cultures' => [['culture_id' => $this->cultureId, 'superficie' => '0.5']],
            'signature' => 'data:image/png;base64,SIGNATURE_PRODUCTEUR',
        ];

        $sansParcelle = $payload;
        unset($sansParcelle['parcelle_id']);
        $this->postJson('/api/controles', $sansParcelle)->assertStatus(422)->assertJsonValidationErrors('parcelle_id');

        $id = $this->postJson('/api/controles', $payload)->assertCreated()->json('id');
        $controle = Controle::findOrFail($id);
        $this->assertSame('Pas de zone tampon', $controle->reponses_part1[1]['commentaire']);
        $this->assertSame('data:image/png;base64,SIGNATURE_PRODUCTEUR', $controle->signature_producteur);

        $this->getJson("/api/controles/$id")
            ->assertOk()
            ->assertJsonPath('reponses_part1.1.conforme', false)
            ->assertJsonPath('village.nom', 'Agou')
            ->assertJsonPath('organisation.nom', 'Coop Agou')
            ->assertJsonPath('producteur.nom', 'Amegah');

        $liste = $this->getJson('/api/controles')->assertOk()->json('data.0');
        $this->assertArrayNotHasKey('signature_producteur', $liste);
        $this->assertArrayNotHasKey('reponses_part1', $liste);

        // Fiche producteur : contrôles et identifications du producteur
        $this->getJson("/api/producteurs/{$this->producteurId}")
            ->assertOk()
            ->assertJsonPath('controles.0.id', $id)
            ->assertJsonPath('controles.0.culture.nom', 'Cacao')
            ->assertJsonCount(0, 'identifications');

        // Personne d'autre ne voit ce contrôle : ni un collègue de la même zone, ni une autre zone
        Sanctum::actingAs($this->collegue);
        $this->getJson("/api/controles/$id")->assertForbidden();
        $this->getJson('/api/controles')->assertOk()->assertJsonCount(0, 'data');
        Sanctum::actingAs($this->autreZone);
        $this->getJson("/api/controles/$id")->assertForbidden();
    }

    public function test_un_controleur_ne_voit_aucune_activite_d_un_collegue(): void
    {
        // Le collègue (même zone) a contrôlé un producteur du contrôleur
        $controleCollegue = Controle::create([
            'numero' => 'CTRL-COLLEGUE', 'producteur_id' => $this->producteurId, 'parcelle_id' => $this->parcelleId,
            'culture_id' => $this->cultureId, 'controleur_id' => $this->collegue->id, 'campagne' => '2026-2027',
        ]);
        $arbreId = DB::table('arbres')->insertGetId([
            'parcelle_id' => $this->parcelleId, 'culture_id' => $this->cultureId, 'nombre' => 4,
            'created_at' => now(), 'updated_at' => now(),
        ]);

        Sanctum::actingAs($this->controleur);
        $this->getJson('/api/controles')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/controles/{$controleCollegue->id}")->assertForbidden();
        $this->getJson("/api/producteurs/{$this->producteurId}")->assertOk()->assertJsonCount(0, 'controles');
        $this->getJson("/api/parcelles/{$this->parcelleId}")->assertOk()->assertJsonCount(0, 'controles');
        $this->getJson('/api/parcelles')->assertOk()->assertJsonCount(0, 'data.0.controles');

        // Organisation de la zone enregistrée par le collègue : visible, mais sans son nom
        $this->getJson("/api/organisations/{$this->orgCollegueId}")->assertOk()->assertJsonPath('controleur', null);
        $this->assertArrayNotHasKey('controleur', $this->getJson('/api/organisations')->assertOk()->json('0'));

        // Arbres : seulement ceux des parcelles de ses producteurs
        $this->getJson('/api/arbres')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson("/api/arbres/$arbreId")->assertOk();

        Sanctum::actingAs($this->collegue);
        $this->getJson('/api/controles')->assertOk()->assertJsonCount(1, 'data'); // le sien uniquement
        $this->getJson('/api/arbres')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson("/api/arbres/$arbreId")->assertForbidden();
        $this->putJson("/api/arbres/$arbreId", ['nombre' => 9])->assertForbidden();
        $this->deleteJson("/api/arbres/$arbreId")->assertForbidden();
        $this->postJson('/api/arbres', ['parcelle_id' => $this->parcelleId, 'culture_id' => $this->cultureId, 'nombre' => 2])
            ->assertForbidden();
        $this->assertDatabaseHas('arbres', ['id' => $arbreId, 'nombre' => 4]);
    }
}
