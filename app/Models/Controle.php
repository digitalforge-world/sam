<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Controle extends Model
{
    protected $fillable = [
        'numero', 'parcelle_id', 'producteur_id', 'village_id', 'organisation_id', 'culture_id',
        'controleur_id', 'superficie_parcelle', 'superficie_bio', 'campagne',
        'reponses_part1', 'reponses_part2', 'autres_cultures', 'signature_producteur',
    ];

    protected $casts = [
        'reponses_part1' => 'array',
        'reponses_part2' => 'array',
        'autres_cultures' => 'array',
    ];

    public function parcelle(): BelongsTo     { return $this->belongsTo(Parcelle::class); }
    public function producteur(): BelongsTo   { return $this->belongsTo(Producteur::class); }
    public function village(): BelongsTo      { return $this->belongsTo(Village::class); }
    public function organisation(): BelongsTo { return $this->belongsTo(OrganisationPaysanne::class, 'organisation_id'); }
    public function culture(): BelongsTo      { return $this->belongsTo(Culture::class); }
    public function controleur(): BelongsTo   { return $this->belongsTo(User::class, 'controleur_id'); }
}
