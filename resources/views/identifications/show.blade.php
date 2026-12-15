@extends('layouts.app')
@section('title', 'Détails de l\'identification')

@section('breadcrumb')
    <li class="breadcrumb-item"><a href="{{ route('dashboard') }}">Accueil</a></li>
    <li class="breadcrumb-item"><a href="{{ route('identifications.index') }}">Identifications</a></li>
    <li class="breadcrumb-item current">Détails</li>
@endsection

@php
    $i = $identification;

    // Libellés lisibles des valeurs enregistrées par l'application mobile
    $PENTES = ['WITHOUT' => 'Sans pente', 'LOW' => 'Faible', 'MODERATE' => 'Modérée', 'HIGH' => 'Forte'];
    $TYPES = ['SINGLE' => 'Culture unique', 'MIXED' => 'Culture mixte', 'AGROFORESTRY' => 'Agroforesterie'];
    $APPROBATIONS = ['OK' => 'OK — Conforme', 'BIO' => 'BIO — Agriculture biologique', 'DECLASSIFIED' => 'Déclassée'];
    $STATUT = [
        'APPROUVE' => ['Approuvée', 'badge-bio', 'circle-check'],
        'REJETE' => ['Rejetée', 'badge-error', 'circle-x'],
        'EN_ATTENTE' => ['En attente de validation', 'badge-ok', 'clock'],
    ][$i->statut] ?? ['En attente de validation', 'badge-ok', 'clock'];

    $nomDe = fn ($u) => $u ? trim(($u->name ?? $u->nom ?? '') . ' ' . ($u->prenom ?? '')) : null;
    $ha = fn ($v) => ($v === null || $v === '') ? '—' : number_format((float) $v, 4, ',', ' ') . ' ha';
    $dateDe = function ($v, $heure = false) {
        if (! $v) return null;
        try {
            $d = $v instanceof \DateTimeInterface ? \Carbon\Carbon::instance($v) : \Carbon\Carbon::parse($v);
            return $d->format($heure ? 'd/m/Y à H:i' : 'd/m/Y');
        } catch (\Throwable $e) {
            return (string) $v;
        }
    };
    // Image enregistrée en base64 (avec ou sans préfixe), en URL ou en fichier
    $imageDe = function ($v, $mime) {
        if (! $v) return null;
        if (\Illuminate\Support\Str::startsWith($v, ['data:image', 'http'])) return $v;
        if (strlen($v) > 500) return "data:$mime;base64,$v";
        return \Illuminate\Support\Facades\Storage::url($v);
    };

    $producteur = $i->producteur;
    $village = $i->villageRef?->nom ?? $i->village;
    $organisation = $i->organisationRef?->nom ?? $i->organisation_paysanne;
    $photo = $imageDe($i->photo_parcelle, 'image/jpeg');
    $signature = $imageDe($i->signature_producteur, 'image/png');

    // Points GPS et périmètre (formule de haversine)
    $points = is_array($i->coordonnees_polygon) ? array_values(array_filter($i->coordonnees_polygon, 'is_array')) : [];
    $lat = fn ($p) => (float) ($p['latitude'] ?? $p['lat'] ?? 0);
    $lng = fn ($p) => (float) ($p['longitude'] ?? $p['lng'] ?? $p['lon'] ?? 0);
    $perimetre = 0;
    $n = count($points);
    if ($n >= 3) {
        for ($k = 0; $k < $n; $k++) {
            $a = $points[$k];
            $b = $points[($k + 1) % $n];
            $dLat = deg2rad($lat($b) - $lat($a));
            $dLng = deg2rad($lng($b) - $lng($a));
            $h = sin($dLat / 2) ** 2 + cos(deg2rad($lat($a))) * cos(deg2rad($lat($b))) * sin($dLng / 2) ** 2;
            $perimetre += 2 * 6371000 * asin(min(1, sqrt($h)));
        }
    }

    // Pratiques : pour les deux dernières, « Oui » est un point d'attention
    $PRATIQUES = [
        'participation_formations' => 'Participation aux formations',
        'diversite_biologique' => 'Diversité biologique encouragée',
        'gestion_dechets' => 'Gestion des déchets',
        'rotation_cultures' => 'Rotation des cultures',
        'isolement_parcelles' => 'Isolement des parcelles',
        'preparation_sol' => 'Préparation du sol',
        'fertilisation' => 'Fertilisation',
        'semences' => 'Semences',
        'gestion_adventices' => 'Gestion des adventices',
        'gestion_ravageurs' => 'Gestion des ravageurs et maladies',
        'recolte' => 'Récolte',
        'stockage' => 'Stockage',
        'production_parallele' => 'Production parallèle',
        'emballage_non_conforme' => 'Emballages de produits non conformes',
    ];
    $ATTENTION_SI_OUI = ['production_parallele', 'emballage_non_conforme'];

    $DATES = [
        'date_preparation_sol' => 'Préparation du sol / labour',
        'date_semis' => 'Semis',
        'date_sarclage_1' => '1er sarclage',
        'date_sarclage_2' => '2e sarclage',
        'date_fertilisation' => 'Apport fumier / engrais organique',
        'date_recolte' => 'Récolte',
    ];

    $arbres = is_array($i->arbres) ? array_values(array_filter($i->arbres, 'is_array')) : [];
    $historique = is_array($i->historique) ? array_values(array_filter($i->historique, 'is_array')) : [];
    $dernierRejet = $i->validations->where('action', 'REJETEE')->last();
@endphp

@push('styles')
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="" />
<style>
    .ident-titre { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .ident-sous-titre { color: var(--color-text-secondary); font-size: 14px; margin-top: 6px; }
    .ident-sous-titre a { color: var(--color-primary); font-weight: 600; text-decoration: none; }
    .ident-chiffres { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 16px; margin-bottom: 20px; }
    .ident-chiffre { background: var(--color-bg-card); border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: 16px 18px; display: flex; align-items: center; gap: 14px; box-shadow: var(--shadow-sm); }
    .ident-chiffre-icone { width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: var(--color-primary-light); color: var(--color-primary); flex-shrink: 0; }
    .ident-chiffre-valeur { font-size: 20px; font-weight: 800; color: var(--color-text-primary); line-height: 1.2; }
    .ident-chiffre-libelle { font-size: 12px; color: var(--color-text-secondary); margin-top: 2px; }

    .ident-grille { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(300px, 1fr); gap: 20px; align-items: start; }
    .ident-colonne { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
    @media (max-width: 1100px) { .ident-grille { grid-template-columns: 1fr; } }

    .ident-carte .card-header { padding: 16px 20px 14px; }
    .ident-carte .card-body { padding: 16px 20px 20px; }
    .ident-carte-titre { display: flex; align-items: center; gap: 8px; }
    .ident-compte { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); background: #F3F4F6; padding: 2px 8px; border-radius: 10px; }

    .ident-liste { margin: 0; }
    .ident-ligne { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--color-border); }
    .ident-ligne:last-child { border-bottom: none; }
    .ident-ligne dt { color: var(--color-text-secondary); font-size: 13px; font-weight: 500; flex-shrink: 0; }
    .ident-ligne dd { margin: 0; font-weight: 600; color: var(--color-text-primary); text-align: right; font-size: 14px; }
    .ident-ligne dd a { color: var(--color-primary); text-decoration: none; }
    .ident-vide { color: var(--color-text-muted); font-weight: 400; }

    #map { height: 380px; width: 100%; border-radius: var(--radius-md); z-index: 1; border: 1px solid var(--color-border); }
    .superficie-label { background: rgba(255, 255, 255, .92); padding: 4px 10px; border-radius: 20px; color: #124832; font-weight: 800; font-size: 13px; white-space: nowrap; box-shadow: 0 1px 4px rgba(0, 0, 0, .25); width: auto !important; height: auto !important; transform: translate(-50%, -50%); }
    .ident-coords summary { cursor: pointer; font-weight: 600; font-size: 13px; color: var(--color-primary); margin-top: 14px; }
    .ident-coords table { width: 100%; border-collapse: collapse; margin-top: 10px; font-family: var(--font-mono); font-size: 12px; }
    .ident-coords th, .ident-coords td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--color-border); }
    .ident-coords th { font-family: var(--font-base); color: var(--color-text-secondary); font-weight: 600; }

    .ident-pratiques { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; }
    .ident-pratique { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px; border-radius: var(--radius-md); border: 1px solid var(--color-border); font-size: 13px; }
    .ident-reponse { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 10px; flex-shrink: 0; }
    .ident-oui { background: #DCFCE7; color: #166534; }
    .ident-non { background: #F3F4F6; color: #4B5563; }
    .ident-alerte { background: #FEF3C7; color: #92400E; }

    .ident-media { width: 100%; border-radius: var(--radius-md); border: 1px solid var(--color-border); display: block; }
    .ident-photo { max-height: 300px; object-fit: cover; }
    .ident-signature { max-height: 170px; object-fit: contain; background: #fff; padding: 8px; }

    .ident-etapes { list-style: none; padding: 0; margin: 0; }
    .ident-etape { display: flex; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--color-border); }
    .ident-etape:last-child { border-bottom: none; }
    .ident-point { width: 10px; height: 10px; border-radius: 50%; margin-top: 6px; flex-shrink: 0; }

    .ident-bandeau { margin-bottom: 20px; padding: 18px 20px; border-radius: var(--radius-lg); }
    .ident-bouton { border: none; padding: 10px 20px; color: #fff; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; font-weight: 600; font-family: inherit; }
</style>
@endpush

@section('content')
{{-- ── En-tête ─────────────────────────────────────────── --}}
<div class="page-header" style="align-items: flex-start; gap: 16px; flex-wrap: wrap;">
    <div>
        <div class="ident-titre">
            <h1 class="page-title">{{ $i->nom_parcelle ?: 'Identification ' . $i->numero }}</h1>
            <span class="badge-status {{ $STATUT[1] }}"><i data-lucide="{{ $STATUT[2] }}" style="width:14px;height:14px"></i> {{ $STATUT[0] }}</span>
            @if($i->statut === 'APPROUVE' && $i->approbation)
                <span class="badge-status badge-info">{{ $APPROBATIONS[$i->approbation] ?? $i->approbation }}</span>
            @endif
        </div>
        <div class="ident-sous-titre">
            {{ $i->numero }} · Campagne {{ $i->campagne }}
            @if($producteur)
                · Producteur : <a href="{{ route('producteurs.show', $producteur) }}">{{ $nomDe($producteur) }}</a>
            @endif
        </div>
    </div>
    <div class="header-actions" style="display:flex; gap:10px; flex-wrap:wrap;">
        <a href="{{ route('identifications.index') }}" class="btn-secondary-custom">
            <i data-lucide="arrow-left" style="width:16px;height:16px"></i> Retour
        </a>
        <a href="{{ route('identifications.edit', $i) }}" class="btn-primary-custom">
            <i data-lucide="pencil" style="width:16px;height:16px"></i> Modifier
        </a>
    </div>
</div>

{{-- ── Circuit de validation ───────────────────────────── --}}
@if($i->statut === 'REJETE')
<div class="ident-bandeau" style="background:#FEF2F2; border:1px solid #FECACA;">
    <div style="display:flex; gap:12px; align-items:flex-start;">
        <i data-lucide="undo-2" style="width:20px;height:20px;color:#DC2626;flex-shrink:0;margin-top:2px"></i>
        <div>
            <div style="font-weight:700; color:#991B1B;">Rejetée — renvoyée au contrôleur pour correction</div>
            <div style="margin-top:6px; white-space:pre-line; color:#7F1D1D;">{{ $i->motif_rejet }}</div>
            <div style="margin-top:8px; font-size:12px; color:#991B1B;">
                Par {{ $nomDe($i->validateur) ?: '—' }} le {{ $dateDe($i->valide_le, true) ?? '—' }}.
                En attente de la correction du contrôleur.
            </div>
        </div>
    </div>
</div>
@endif

@can('identifications.approve')
@if($i->statut === 'EN_ATTENTE')
<div id="validation" class="ident-bandeau" style="background:#F0F7FF; border:1px solid #CCE3FF;">
    <h3 class="card-title" style="margin-bottom: 1rem; display: flex; align-items: center; gap: 10px;">
        <i data-lucide="shield-check" style="width:20px;height:20px; color: var(--color-primary);"></i>
        Décision de validation
    </h3>

    @if(($i->soumissions ?? 1) > 1 && $dernierRejet)
    <div style="margin-bottom: 1rem; padding: 12px 14px; border-radius: 8px; background:#FFFBEB; border:1px solid #FDE68A; color:#92400E;">
        <strong>Correction reçue ({{ $i->soumissions }}e envoi).</strong>
        Vérifiez que le motif du rejet précédent a été corrigé :
        <div style="margin-top:6px; white-space:pre-line; font-style:italic;">« {{ $dernierRejet->motif }} »</div>
    </div>
    @endif

    <form id="form-validation" action="{{ route('identifications.approve', $i) }}" method="POST">
        @csrf
        @method('PATCH')

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1.5rem; margin-bottom: 1.25rem;">
            <div>
                <label for="approbation" class="form-label" style="font-weight: 600; margin-bottom: 0.5rem; display: block;">Type d'approbation (si approuvée)</label>
                <select name="approbation" id="approbation" class="form-select" style="width: 100%;">
                    <option value="OK" @selected(old('approbation') === 'OK')>OK - Conforme</option>
                    <option value="BIO" @selected(old('approbation') === 'BIO')>BIO - Agriculture Biologique</option>
                    <option value="DECLASSIFIED" @selected(old('approbation') === 'DECLASSIFIED')>Déclassé</option>
                </select>
            </div>

            <div>
                <label for="motif_rejet" class="form-label" style="font-weight: 600; margin-bottom: 0.5rem; display: block;">
                    Motif du rejet <span style="color:var(--color-danger)">(obligatoire pour rejeter)</span>
                </label>
                <textarea name="motif_rejet" id="motif_rejet" rows="3" class="form-input" style="width: 100%; resize: vertical;"
                    placeholder="Ex. : Le tracé GPS ne couvre pas toute la parcelle ; la photo est floue ; la date de semis manque…">{{ old('motif_rejet') }}</textarea>
                @error('motif_rejet')<div class="form-error" style="margin-top:4px">{{ $message }}</div>@enderror
                <div id="motif-erreur" class="form-error" role="alert" hidden style="margin-top:6px; color:var(--color-danger); font-weight:600; font-size:13px;">
                    Indiquez le motif du rejet (5 caractères minimum) : le contrôleur en a besoin pour corriger.
                </div>
                <div class="form-help" style="margin-top:4px">Le contrôleur verra ce texte dans son application mobile.</div>
            </div>
        </div>

        <div style="display: flex; gap: 12px; justify-content: flex-end; flex-wrap: wrap;">
            <button type="submit" name="statut" value="REJETE" class="ident-bouton" style="background-color: var(--color-danger);"
                data-confirm="Elle sera renvoyée au contrôleur avec ce motif. Il pourra la corriger depuis son téléphone."
                data-confirm-titre="Rejeter cette identification ?" data-confirm-bouton="Rejeter et renvoyer" data-confirm-ton="danger">
                <i data-lucide="undo-2" style="width:18px;height:18px"></i> Rejeter et renvoyer au contrôleur
            </button>
            <button type="submit" name="statut" value="APPROUVE" class="ident-bouton" style="background-color: var(--color-primary);"
                data-confirm="Le contrôleur verra la décision dans son application."
                data-confirm-titre="Approuver cette identification ?" data-confirm-bouton="Approuver" data-confirm-ton="succes">
                <i data-lucide="check" style="width:18px;height:18px"></i> Approuver
            </button>
        </div>
    </form>
</div>
<script>
    // Rejet sans motif : message sous le champ (pas de fenêtre), avant la confirmation
    (function () {
        var form = document.getElementById('form-validation');
        var motif = document.getElementById('motif_rejet');
        var erreur = document.getElementById('motif-erreur');
        form.addEventListener('submit', function (e) {
            if (!e.submitter || e.submitter.value !== 'REJETE') return;
            if (motif.value.trim().length < 5) {
                e.preventDefault();
                erreur.hidden = false;
                motif.style.borderColor = 'var(--color-danger)';
                motif.focus();
            }
        });
        motif.addEventListener('input', function () {
            if (motif.value.trim().length >= 5) {
                erreur.hidden = true;
                motif.style.borderColor = '';
            }
        });
    })();
    // Arrivée depuis le bouton « Rejeter » de la liste : placer le curseur dans le motif
    if (location.hash === '#validation') {
        document.addEventListener('DOMContentLoaded', function () { document.getElementById('motif_rejet')?.focus(); });
    }
</script>
@endif
@endcan

{{-- ── Chiffres clés ───────────────────────────────────── --}}
<div class="ident-chiffres">
    <div class="ident-chiffre">
        <div class="ident-chiffre-icone"><i data-lucide="ruler" style="width:20px;height:20px"></i></div>
        <div><div class="ident-chiffre-valeur">{{ $ha($i->superficie) }}</div><div class="ident-chiffre-libelle">Superficie</div></div>
    </div>
    <div class="ident-chiffre">
        <div class="ident-chiffre-icone"><i data-lucide="map-pin" style="width:20px;height:20px"></i></div>
        <div><div class="ident-chiffre-valeur">{{ $n }}</div><div class="ident-chiffre-libelle">Points GPS relevés</div></div>
    </div>
    <div class="ident-chiffre">
        <div class="ident-chiffre-icone"><i data-lucide="scan" style="width:20px;height:20px"></i></div>
        <div><div class="ident-chiffre-valeur">{{ $n >= 3 ? number_format($perimetre, 0, ',', ' ') . ' m' : '—' }}</div><div class="ident-chiffre-libelle">Périmètre</div></div>
    </div>
    <div class="ident-chiffre">
        <div class="ident-chiffre-icone"><i data-lucide="calendar" style="width:20px;height:20px"></i></div>
        <div><div class="ident-chiffre-valeur">{{ $dateDe($i->created_at) }}</div><div class="ident-chiffre-libelle">Identifiée à {{ $i->created_at?->format('H:i') }}</div></div>
    </div>
</div>

<div class="ident-grille">
    {{-- ══ Colonne principale ══ --}}
    <div class="ident-colonne">
        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="map" style="width:18px;height:18px"></i> Carte de la parcelle</h3>
            </div>
            <div class="card-body">
                @if($n >= 3)
                    <div id="map"></div>
                @else
                    <div class="empty-state">
                        <div class="empty-icon"><i data-lucide="map-pin-off" style="width:24px;height:24px"></i></div>
                        <div class="empty-title" style="font-size: .9rem;">Pas assez de points GPS pour tracer la parcelle.</div>
                    </div>
                @endif
                @if($n > 0)
                    <details class="ident-coords">
                        <summary>Afficher les coordonnées ({{ $n }} points)</summary>
                        <table>
                            <thead><tr><th>Point</th><th>Latitude</th><th>Longitude</th></tr></thead>
                            <tbody>
                                @foreach($points as $k => $p)
                                    <tr><td>{{ $k + 1 }}</td><td>{{ number_format($lat($p), 6, '.', '') }}</td><td>{{ number_format($lng($p), 6, '.', '') }}</td></tr>
                                @endforeach
                            </tbody>
                        </table>
                    </details>
                @endif
            </div>
        </div>

        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="sprout" style="width:18px;height:18px"></i> Pratiques culturales</h3>
            </div>
            <div class="card-body">
                <div class="ident-pratiques">
                    @foreach($PRATIQUES as $champ => $libelle)
                        @php
                            $oui = (bool) $i->{$champ};
                            $classe = $oui ? (in_array($champ, $ATTENTION_SI_OUI, true) ? 'ident-alerte' : 'ident-oui') : 'ident-non';
                        @endphp
                        <div class="ident-pratique">
                            <span>{{ $libelle }}</span>
                            <span class="ident-reponse {{ $classe }}">
                                <i data-lucide="{{ $oui ? (in_array($champ, $ATTENTION_SI_OUI, true) ? 'triangle-alert' : 'check') : 'x' }}" style="width:12px;height:12px"></i>
                                {{ $oui ? 'Oui' : 'Non' }}
                            </span>
                        </div>
                    @endforeach
                </div>
            </div>
        </div>

        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="calendar-days" style="width:18px;height:18px"></i> Calendrier des opérations</h3>
            </div>
            <div class="card-body">
                <dl class="ident-liste">
                    @foreach($DATES as $champ => $libelle)
                        <div class="ident-ligne">
                            <dt>{{ $libelle }}</dt>
                            <dd>@if($d = $dateDe($i->{$champ})){{ $d }}@else<span class="ident-vide">Non renseignée</span>@endif</dd>
                        </div>
                    @endforeach
                </dl>
            </div>
        </div>

        @if(count($arbres) || count($historique))
        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="trees" style="width:18px;height:18px"></i> Arbres et historique des cultures</h3>
            </div>
            <div class="card-body">
                <dl class="ident-liste">
                    @foreach($arbres as $a)
                        <div class="ident-ligne"><dt>{{ $a['nom'] ?? 'Arbre' }}</dt><dd>{{ $a['nombre'] ?? '—' }} arbre(s)</dd></div>
                    @endforeach
                    @foreach($historique as $h)
                        <div class="ident-ligne">
                            <dt>Campagne {{ $h['annee'] ?? '—' }}</dt>
                            <dd>{{ collect([$h['cropLabel'] ?? $h['crop'] ?? null])->merge($h['chemicals'] ?? [])->filter()->implode(' · ') ?: '—' }}</dd>
                        </div>
                    @endforeach
                </dl>
            </div>
        </div>
        @endif

        @if($i->commentaire)
        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="message-square" style="width:18px;height:18px"></i> Commentaire du contrôleur</h3>
            </div>
            <div class="card-body" style="white-space: pre-line; line-height: 1.6;">{{ $i->commentaire }}</div>
        </div>
        @endif
    </div>

    {{-- ══ Colonne latérale ══ --}}
    <div class="ident-colonne">
        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="info" style="width:18px;height:18px"></i> Informations</h3>
            </div>
            <div class="card-body">
                <dl class="ident-liste">
                    <div class="ident-ligne"><dt>Producteur</dt>
                        <dd>@if($producteur)<a href="{{ route('producteurs.show', $producteur) }}">{{ $nomDe($producteur) }}</a>@else<span class="ident-vide">—</span>@endif</dd></div>
                    <div class="ident-ligne"><dt>Statut du producteur</dt><dd>{{ $i->statut_producteur ? ucfirst($i->statut_producteur) : '—' }}</dd></div>
                    <div class="ident-ligne"><dt>Village</dt><dd>{!! $village ? e($village) : '<span class="ident-vide">Non renseigné</span>' !!}</dd></div>
                    <div class="ident-ligne"><dt>Organisation</dt><dd>{!! $organisation ? e($organisation) : '<span class="ident-vide">Non renseignée</span>' !!}</dd></div>
                    <div class="ident-ligne"><dt>Culture à certifier</dt><dd>{{ $i->culture?->nom ?? '—' }}</dd></div>
                    <div class="ident-ligne"><dt>Type de culture</dt><dd>{{ $TYPES[$i->type_culture] ?? ($i->type_culture ?: '—') }}</dd></div>
                    <div class="ident-ligne"><dt>Niveau de pente</dt><dd>{{ $PENTES[$i->niveau_pente] ?? ($i->niveau_pente ?: '—') }}</dd></div>
                    <div class="ident-ligne"><dt>Rencontre avec</dt><dd>{{ $i->rencontre_avec ?: '—' }}</dd></div>
                    <div class="ident-ligne"><dt>Contrôleur</dt><dd>{{ $nomDe($i->controleur) ?: '—' }}</dd></div>
                    <div class="ident-ligne"><dt>Campagne</dt><dd>{{ $i->campagne }}</dd></div>
                </dl>
            </div>
        </div>

        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="trees" style="width:18px;height:18px"></i> Environnement</h3>
            </div>
            <div class="card-body">
                <dl class="ident-liste">
                    <div class="ident-ligne"><dt>Cours d'eau</dt><dd>{{ $i->a_cours_eau ? 'Oui' : 'Non' }}</dd></div>
                    <div class="ident-ligne"><dt>Maisons environnantes</dt><dd>{{ $i->maisons_environnantes ? 'Oui' : 'Non' }}</dd></div>
                    <div class="ident-ligne"><dt>Cultures à proximité</dt><dd>{{ $i->cultures_proximite ?: '—' }}</dd></div>
                </dl>
            </div>
        </div>

        @if($i->validations->isNotEmpty())
        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="history" style="width:18px;height:18px"></i> Suivi de validation</h3>
                <span class="ident-compte">{{ $i->validations->count() }}</span>
            </div>
            <div class="card-body">
                <ol class="ident-etapes">
                    @foreach($i->validations as $v)
                        @php
                            $couleur = match ($v->action) {
                                'APPROUVEE' => 'var(--color-success)',
                                'REJETEE' => 'var(--color-danger)',
                                'RESOUMISE' => 'var(--color-info)',
                                default => 'var(--color-text-muted)',
                            };
                        @endphp
                        <li class="ident-etape">
                            <span class="ident-point" style="background: {{ $couleur }};"></span>
                            <div>
                                <div style="font-weight:600;">{{ $v->libelle }}</div>
                                <div style="font-size:12px; color:var(--color-text-secondary);">{{ $dateDe($v->created_at, true) }} · {{ $nomDe($v->user) ?: '—' }}</div>
                                @if($v->motif)
                                    <div style="margin-top:4px; white-space:pre-line; font-size:13px;">« {{ $v->motif }} »</div>
                                @endif
                            </div>
                        </li>
                    @endforeach
                </ol>
            </div>
        </div>
        @endif

        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="image" style="width:18px;height:18px"></i> Photo de la parcelle</h3>
            </div>
            <div class="card-body">
                @if($photo)
                    <img src="{{ $photo }}" alt="Photo de la parcelle" class="ident-media ident-photo">
                @else
                    <div class="ident-vide">Aucune photo enregistrée.</div>
                @endif
            </div>
        </div>

        <div class="card ident-carte">
            <div class="card-header">
                <h3 class="card-title ident-carte-titre"><i data-lucide="pen-tool" style="width:18px;height:18px"></i> Signature du producteur</h3>
            </div>
            <div class="card-body">
                @if($signature)
                    <img src="{{ $signature }}" alt="Signature du producteur" class="ident-media ident-signature">
                @else
                    <div class="ident-vide">Aucune signature enregistrée.</div>
                @endif
            </div>
        </div>
    </div>
</div>
@endsection

@push('scripts')
@if($n >= 3)
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin=""></script>
<script>
document.addEventListener('DOMContentLoaded', function () {
    const points = @json(array_map(fn ($p) => [$lat($p), $lng($p)], $points));

    // maxNativeZoom : au-delà, on agrandit les dernières images disponibles au lieu
    // d'afficher « Map data not yet available » (petites parcelles = zoom très fort).
    const standard = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxNativeZoom: 19, maxZoom: 21, attribution: '&copy; OpenStreetMap'
    });
    const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxNativeZoom: 17, maxZoom: 21, attribution: '&copy; Esri'
    });
    const map = L.map('map', { scrollWheelZoom: false, maxZoom: 21, layers: [satellite] });
    L.control.layers({ 'Satellite': satellite, 'Plan': standard }).addTo(map);

    const polygone = L.polygon(points, { color: '#FACC15', weight: 3, fillColor: '#22C55E', fillOpacity: 0.25 }).addTo(map);
    points.forEach(function (p, k) {
        L.circleMarker(p, { radius: 5, color: '#fff', weight: 2, fillColor: '#1B6B4A', fillOpacity: 1 })
            .bindTooltip('Point ' + (k + 1)).addTo(map);
    });
    map.fitBounds(polygone.getBounds(), { padding: [30, 30], maxZoom: 20 });

    L.marker(polygone.getBounds().getCenter(), {
        interactive: false,
        icon: L.divIcon({ className: 'superficie-label', html: @json($ha($i->superficie)) })
    }).addTo(map);
});
</script>
@endif
@endpush
