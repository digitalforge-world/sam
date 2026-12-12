<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Une ligne du journal de validation d'une identification.
 */
class IdentificationValidation extends Model
{
    public const SOUMISE = 'SOUMISE';
    public const RESOUMISE = 'RESOUMISE';
    public const APPROUVEE = 'APPROUVEE';
    public const REJETEE = 'REJETEE';

    protected $fillable = ['identification_id', 'user_id', 'action', 'motif'];

    public function identification(): BelongsTo { return $this->belongsTo(Identification::class); }
    public function user(): BelongsTo { return $this->belongsTo(User::class); }

    public function getLibelleAttribute(): string
    {
        return match ($this->action) {
            self::SOUMISE => 'Soumise',
            self::RESOUMISE => 'Corrigée et renvoyée',
            self::APPROUVEE => 'Approuvée',
            self::REJETEE => 'Rejetée',
            default => $this->action,
        };
    }
}
