<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Route;

/**
 * Action envoyée au serveur par un contrôleur depuis l'application mobile
 * (voir App\Http\Middleware\JournaliserActiviteMobile).
 */
class Activite extends Model
{
    protected $fillable = ['user_id', 'type', 'action', 'sujet_id', 'libelle', 'details'];

    protected $casts = [
        'details' => 'array',
    ];

    /** Phrase affichée après le nom du contrôleur, par « type.action ». */
    private const PHRASES = [
        'controle.creation' => 'a réalisé le contrôle interne',
        'controle.modification' => 'a modifié le contrôle interne',
        'controle.suppression' => 'a supprimé le contrôle interne',
        'identification.creation' => 'a envoyé l\'identification',
        'identification.renvoi' => 'a corrigé et renvoyé l\'identification',
        'identification.modification' => 'a modifié l\'identification',
        'identification.suppression' => 'a supprimé l\'identification',
        'producteur.creation' => 'a enregistré le producteur',
        'producteur.modification' => 'a modifié le producteur',
        'producteur.suppression' => 'a supprimé le producteur',
        'parcelle.creation' => 'a ajouté la parcelle',
        'parcelle.modification' => 'a modifié la parcelle',
        'parcelle.suppression' => 'a supprimé la parcelle',
        'organisation.creation' => 'a créé l\'organisation',
        'organisation.modification' => 'a modifié l\'organisation',
        'organisation.suppression' => 'a supprimé l\'organisation',
        'arbre.creation' => 'a ajouté des arbres :',
        'arbre.modification' => 'a modifié des arbres :',
        'arbre.suppression' => 'a retiré des arbres :',
        'village.creation' => 'a créé le village',
        'profil.modification' => 'a modifié son profil',
        'profil.mot_de_passe' => 'a changé son mot de passe',
        'profil.signature' => 'a enregistré sa signature',
        'profil.signature_suppression' => 'a supprimé sa signature',
    ];

    /** [icône Lucide, fond, couleur] */
    private const APPARENCES = [
        'controle' => ['clipboard-check', '#E8F5EE', '#1B6B4A'],
        'identification' => ['file-check', '#EFF6FF', '#2563EB'],
        'producteur' => ['user-plus', '#F5F3FF', '#7C3AED'],
        'parcelle' => ['land-plot', '#ECFDF5', '#059669'],
        'organisation' => ['users', '#FFF7ED', '#C2410C'],
        'arbre' => ['tree-deciduous', '#F0FDF4', '#15803D'],
        'village' => ['home', '#F0F9FF', '#0369A1'],
        'profil' => ['user-cog', '#F3F4F6', '#4B5563'],
    ];

    /** Libellés des filtres de la page « Activité terrain ». */
    public const TYPES = [
        'controle' => 'Contrôles internes',
        'identification' => 'Identifications',
        'producteur' => 'Producteurs',
        'parcelle' => 'Parcelles',
        'organisation' => 'Organisations',
        'arbre' => 'Arbres',
        'village' => 'Villages',
        'profil' => 'Profils',
    ];

    public function acteur(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public static function journaliser(?User $acteur, string $type, string $action, ?int $sujetId, ?string $libelle, ?array $details = null): self
    {
        return static::create([
            'user_id' => $acteur?->id,
            'type' => $type,
            'action' => $action,
            'sujet_id' => $sujetId,
            'libelle' => $libelle !== null ? mb_strimwidth($libelle, 0, 255, '…') : null,
            'details' => $details ?: null,
        ]);
    }

    /** Activités envoyées par les autres, pas encore vues par cet utilisateur. */
    public function scopeNonVuesPar(Builder $q, User $user): Builder
    {
        return $q->where('id', '>', (int) $user->activite_vue_id)
            ->where(fn ($w) => $w->whereNull('user_id')->orWhere('user_id', '!=', $user->id));
    }

    /**
     * Compteur et dernières activités pour la cloche. Ne plante jamais : si la table
     * n'existe pas encore (migration non lancée sur le serveur), la cloche reste vide.
     *
     * @return array{disponible: bool, non_vues: int, recentes: Collection}
     */
    public static function pourLaCloche(?User $user, int $nombre = 8): array
    {
        $vide = ['disponible' => false, 'non_vues' => 0, 'recentes' => collect()];
        if (! $user) {
            return $vide;
        }

        try {
            return [
                'disponible' => true,
                'non_vues' => static::nonVuesPar($user)->count(),
                'recentes' => static::with('acteur:id,name,prenom')->latest('id')->limit($nombre)->get(),
            ];
        } catch (\Throwable $e) {
            return $vide;
        }
    }

    public static function marquerVues(User $user): void
    {
        $dernier = static::max('id');
        if ($dernier && $dernier > (int) $user->activite_vue_id) {
            $user->forceFill(['activite_vue_id' => $dernier])->saveQuietly();
        }
    }

    public function phrase(): string
    {
        return self::PHRASES["{$this->type}.{$this->action}"] ?? 'a envoyé une modification';
    }

    public function nomActeur(): string
    {
        $u = $this->acteur;

        return $u ? trim(($u->name ?? '') . ' ' . ($u->prenom ?? '')) : 'Un contrôleur supprimé';
    }

    public function icone(): string
    {
        return (self::APPARENCES[$this->type] ?? self::APPARENCES['profil'])[0];
    }

    public function fond(): string
    {
        return $this->action === 'suppression' ? '#FEF2F2' : (self::APPARENCES[$this->type] ?? self::APPARENCES['profil'])[1];
    }

    public function couleur(): string
    {
        return $this->action === 'suppression' ? '#DC2626' : (self::APPARENCES[$this->type] ?? self::APPARENCES['profil'])[2];
    }

    /** Précision affichée sous la phrase (ex. nombre de non-conformités). */
    public function precision(): ?string
    {
        if ($this->type === 'controle' && isset($this->details['non_conformites'])) {
            $n = (int) $this->details['non_conformites'];

            return $n === 0 ? 'Conforme sur tous les points' : $n . ' non-conformité' . ($n > 1 ? 's' : '');
        }

        return null;
    }

    public function estAlerte(): bool
    {
        return $this->action === 'suppression'
            || ($this->type === 'controle' && (int) ($this->details['non_conformites'] ?? 0) > 0);
    }

    /** Page de l'administration où voir l'élément (null s'il a été supprimé). */
    public function lien(): ?string
    {
        if ($this->action === 'suppression' || ! $this->sujet_id) {
            return null;
        }

        [$route, $param] = match ($this->type) {
            'controle' => ['controles.show', $this->sujet_id],
            'identification' => ['identifications.show', $this->sujet_id],
            'producteur' => ['producteurs.show', $this->sujet_id],
            'parcelle' => ['parcelles.show', $this->sujet_id],
            'organisation' => ['organisations.show', $this->sujet_id],
            'arbre' => ['parcelles.show', $this->details['parcelle_id'] ?? null],
            'village' => ['areas.villages.edit', $this->sujet_id],
            'profil' => ['users.edit', $this->sujet_id],
            default => [null, null],
        };

        return $route && $param && Route::has($route) ? route($route, $param) : null;
    }
}
