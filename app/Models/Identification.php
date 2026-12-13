<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Identification extends Model
{
    public const EN_ATTENTE = 'EN_ATTENTE';
    public const APPROUVE = 'APPROUVE';
    public const REJETE = 'REJETE';

    // Les champs du circuit de validation (statut, motif_rejet, valide_par, valide_le,
    // soumissions, resoumis_le, parcelle_id) sont affectés explicitement par les
    // contrôleurs, jamais par remplissage de masse depuis une requête.
    protected $fillable = [
        'numero', 'producteur_id', 'controleur_id', 'village_id', 'organisation_id',
        'superficie', 'statut', 'approbation', 'campagne',
        'culture_id', 'village', 'organisation_paysanne', 'statut_producteur', 'nom_parcelle',
        'participation_formations', 'production_parallele', 'diversite_biologique',
        'gestion_dechets', 'emballage_non_conforme', 'rotation_cultures', 'isolement_parcelles',
        'preparation_sol', 'fertilisation', 'semences', 'gestion_adventices', 'gestion_ravageurs',
        'recolte', 'stockage', 'commentaire', 'date_preparation_sol', 'date_semis', 'date_sarclage_1',
        'date_sarclage_2', 'date_fertilisation', 'date_recolte', 'arbres', 'niveau_pente',
        'type_culture', 'a_cours_eau', 'maisons_environnantes', 'cultures_proximite', 'rencontre_avec',
        'photo_parcelle', 'signature_producteur', 'coordonnees_polygon', 'historique'
    ];

    protected $casts = [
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
        'a_cours_eau' => 'boolean',
        'maisons_environnantes' => 'boolean',
        'arbres' => 'array',
        'coordonnees_polygon' => 'array',
        'historique' => 'array',
        'valide_le' => 'datetime',
        'resoumis_le' => 'datetime',
        'soumissions' => 'integer',
    ];


    public function producteur(): BelongsTo { return $this->belongsTo(Producteur::class); }
    public function controleur(): BelongsTo { return $this->belongsTo(User::class, 'controleur_id'); }
    public function validateur(): BelongsTo { return $this->belongsTo(User::class, 'valide_par'); }
    public function parcelle(): BelongsTo { return $this->belongsTo(Parcelle::class); }
    public function culture(): BelongsTo { return $this->belongsTo(Culture::class); }
    public function villageRef(): BelongsTo { return $this->belongsTo(Village::class, 'village_id'); }
    public function organisationRef(): BelongsTo { return $this->belongsTo(OrganisationPaysanne::class, 'organisation_id'); }

    public function validations(): HasMany
    {
        return $this->hasMany(IdentificationValidation::class)->orderBy('created_at')->orderBy('id');
    }

    /** Ajoute une entrée au journal de validation. */
    public function journaliser(string $action, ?int $userId, ?string $motif = null): void
    {
        $this->validations()->create([
            'action' => $action,
            'user_id' => $userId,
            'motif' => $motif,
        ]);
    }
}
