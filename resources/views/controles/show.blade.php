@extends('layouts.app')
@section('title', 'Contrôle interne ' . $controle->numero)

@section('breadcrumb')
    <li class="breadcrumb-item"><a href="{{ route('dashboard') }}">Accueil</a></li>
    <li class="breadcrumb-item"><a href="{{ route('controles.index') }}">Contrôles</a></li>
    <li class="breadcrumb-item current">{{ $controle->numero }}</li>
@endsection

@php
    $c = $controle;
    $points = \App\Support\QuestionnaireControle::points($c->reponses_part1, $c->reponses_part2);
    $aQuestionnaire = $points !== [];
    $nonConformes = array_values(array_filter($points, fn ($p) => ! $p['conforme']));
    $nbPoints = count($points);
    $nbNc = count($nonConformes);
    $nbConformes = $nbPoints - $nbNc;
    $nbSuivis = count(array_filter($nonConformes, fn ($p) => $p['suivi']));
    $taux = $nbPoints ? (int) round($nbConformes * 100 / $nbPoints) : 0;

    $autres = is_array($c->autres_cultures) ? array_values(array_filter($c->autres_cultures, 'is_array')) : [];
    $surfaceAutres = array_sum(array_map(fn ($a) => (float) ($a['superficie'] ?? 0), $autres));

    $nomDe = fn ($u) => $u ? trim(($u->name ?? $u->nom ?? '') . ' ' . ($u->prenom ?? '')) : null;
    // 20 → « 20 ha », 22.5 → « 22,5 ha », 1.125 → « 1,125 ha » (pas de « 20,000 ha » ambigu)
    $ha = fn ($v, $dec = 3) => ($v === null || $v === '') ? null
        : rtrim(rtrim(number_format((float) $v, $dec, ',', ' '), '0'), ',') . ' ha';
    $imageDe = function ($v) {
        if (! $v) return null;
        if (\Illuminate\Support\Str::startsWith($v, ['data:image', 'http'])) return $v;
        return strlen($v) > 500 ? 'data:image/png;base64,' . $v : null;
    };

    $producteur = $c->producteur;
    $superficieParcelle = $c->superficie_parcelle ?? $c->parcelle?->superficie;
    $signatureProducteur = $imageDe($c->signature_producteur);
    $signatureControleur = $imageDe($c->controleur?->signature);
    $date = $c->created_at?->copy()->locale('fr');
@endphp

@push('styles')
<style>
    .ctrl-sous-titre { color: var(--color-text-secondary); font-size: 14px; margin-top: 6px; display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; }
    .ctrl-sous-titre a { color: var(--color-primary); font-weight: 600; text-decoration: none; }
    .ctrl-sous-titre span { display: inline-flex; align-items: center; gap: 5px; }
    .ctrl-mono { font-family: var(--font-mono); font-size: 13px; }

    .ctrl-verdict { display: flex; gap: 14px; align-items: flex-start; padding: 16px 20px; border-radius: var(--radius-lg); margin-bottom: 20px; border: 1px solid; }
    .ctrl-verdict-icone { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .ctrl-verdict-titre { font-weight: 800; font-size: 15px; }
    .ctrl-verdict-texte { font-size: 13.5px; margin-top: 3px; line-height: 1.5; }
    .ctrl-verdict--ok { background: #F0FDF4; border-color: #BBF7D0; color: #14532D; }
    .ctrl-verdict--ok .ctrl-verdict-icone { background: #DCFCE7; color: #15803D; }
    .ctrl-verdict--nc { background: #FFFBEB; border-color: #FDE68A; color: #78350F; }
    .ctrl-verdict--nc .ctrl-verdict-icone { background: #FEF3C7; color: #B45309; }
    .ctrl-verdict--vide { background: #F9FAFB; border-color: var(--color-border); color: #374151; }
    .ctrl-verdict--vide .ctrl-verdict-icone { background: #F3F4F6; color: #6B7280; }

    .ctrl-chiffres { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 16px; margin-bottom: 20px; }
    .ctrl-chiffre { background: #fff; border: 1px solid var(--color-border); border-radius: var(--radius-lg); padding: 16px 18px; box-shadow: var(--shadow-sm); }
    .ctrl-chiffre-haut { display: flex; align-items: center; gap: 12px; }
    .ctrl-chiffre-icone { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; background: var(--color-primary-light); color: var(--color-primary); }
    .ctrl-chiffre-valeur { font-size: 22px; font-weight: 800; line-height: 1.15; color: var(--color-text-primary); }
    .ctrl-chiffre-libelle { font-size: 12px; color: var(--color-text-secondary); margin-top: 2px; }
    .ctrl-barre { height: 6px; border-radius: 999px; background: #F3F4F6; margin-top: 12px; overflow: hidden; }
    .ctrl-barre span { display: block; height: 100%; border-radius: 999px; background: var(--color-primary); }

    .ctrl-grille { display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(300px, 1fr); gap: 20px; align-items: start; }
    .ctrl-colonne { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
    @media (max-width: 1150px) { .ctrl-grille { grid-template-columns: 1fr; } }

    .ctrl-carte .card-header { padding: 16px 20px 14px; }
    .ctrl-carte .card-body { padding: 8px 20px 18px; }
    .ctrl-carte-titre { display: flex; align-items: center; gap: 8px; }
    .ctrl-compte { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); background: #F3F4F6; padding: 2px 8px; border-radius: 10px; }

    .ctrl-filtre { display: inline-flex; background: #F3F4F6; border-radius: 10px; padding: 3px; gap: 2px; }
    .ctrl-filtre button { border: none; background: transparent; padding: 6px 12px; border-radius: 8px; font-size: 13px; font-weight: 600; color: #4B5563; cursor: pointer; font-family: inherit; }
    .ctrl-filtre button[aria-pressed="true"] { background: #fff; color: var(--color-text-primary); box-shadow: var(--shadow-sm); }

    .ctrl-point { display: flex; gap: 14px; padding: 14px 0; border-bottom: 1px solid var(--color-border); }
    .ctrl-point:last-child { border-bottom: none; }
    .ctrl-point[hidden] { display: none; }
    .ctrl-num { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px; flex-shrink: 0; background: #DCFCE7; color: #166534; }
    .ctrl-point--nc .ctrl-num { background: #FEF3C7; color: #92400E; }
    .ctrl-corps { flex: 1; min-width: 0; }
    .ctrl-ligne-titre { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .ctrl-titre { font-weight: 700; font-size: 14.5px; color: var(--color-text-primary); padding-top: 4px; }
    .ctrl-statut { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; white-space: nowrap; flex-shrink: 0; }
    .ctrl-statut--ok { background: #DCFCE7; color: #166534; }
    .ctrl-statut--nc { background: #FEF3C7; color: #92400E; }
    .ctrl-question { font-size: 12.5px; color: var(--color-text-muted); margin-top: 3px; line-height: 1.5; }
    .ctrl-commentaires { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 6px; }
    .ctrl-commentaires li { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; color: #1F2937; background: #F9FAFB; border: 1px solid var(--color-border); border-radius: 10px; padding: 8px 12px; line-height: 1.45; }
    .ctrl-commentaires li i { color: var(--color-text-muted); flex-shrink: 0; margin-top: 2px; }
    .ctrl-sans { font-size: 12.5px; color: var(--color-text-muted); font-style: italic; margin-top: 8px; }

    .ctrl-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .ctrl-table th { text-align: left; font-size: 12px; font-weight: 600; color: var(--color-text-secondary); padding: 10px 10px 8px; border-bottom: 1px solid var(--color-border); white-space: nowrap; }
    .ctrl-table td { padding: 12px 10px; border-bottom: 1px solid var(--color-border); vertical-align: top; color: #1F2937; }
    .ctrl-table tr:last-child td { border-bottom: none; }
    .ctrl-table ul { margin: 0; padding-left: 16px; }
    .ctrl-table li + li { margin-top: 4px; }
    .ctrl-table-defile { overflow-x: auto; }
    .ctrl-tag { display: inline-block; font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 8px; background: #F3F4F6; color: #374151; margin: 0 4px 4px 0; }
    .ctrl-tag--alerte { background: #FEF3C7; color: #92400E; }
    .ctrl-echeance { display: block; font-size: 12px; color: var(--color-text-muted); margin-top: 2px; }
    .ctrl-echeance--depassee { color: #DC2626; font-weight: 700; }

    .ctrl-liste { margin: 0; }
    .ctrl-ligne { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--color-border); }
    .ctrl-ligne:last-child { border-bottom: none; }
    .ctrl-ligne dt { color: var(--color-text-secondary); font-size: 13px; font-weight: 500; flex-shrink: 0; }
    .ctrl-ligne dd { margin: 0; font-weight: 600; color: var(--color-text-primary); text-align: right; font-size: 14px; overflow-wrap: anywhere; }
    .ctrl-ligne dd a { color: var(--color-primary); text-decoration: none; }
    .ctrl-vide { color: var(--color-text-muted); font-weight: 400; }
    .ctrl-avertissement { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; font-size: 13px; display: flex; gap: 8px; }

    .ctrl-signature { border: 1px dashed var(--color-border-strong); border-radius: var(--radius-md); background: #fff; padding: 8px; text-align: center; }
    .ctrl-signature img { max-width: 100%; max-height: 150px; object-fit: contain; }
    .ctrl-signature-legende { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); margin: 14px 0 6px; }
    .ctrl-signature-legende:first-child { margin-top: 6px; }
    .ctrl-signature-absente { padding: 18px 8px; color: var(--color-text-muted); font-size: 13px; }

    @media print {
        .app-sidebar, .app-topbar, .header-actions, .ctrl-filtre, .flash-success, .flash-error { display: none !important; }
        .app-main { margin-left: 0 !important; }
        .app-content { padding: 0 !important; }
        .ctrl-grille { grid-template-columns: 1fr; }
        .card, .ctrl-chiffre { box-shadow: none !important; break-inside: avoid; }
        .ctrl-point { break-inside: avoid; }
        .ctrl-point[hidden] { display: flex !important; }
    }
</style>
@endpush

@section('content')
{{-- ── En-tête ─────────────────────────────────────────── --}}
<div class="page-header" style="align-items:flex-start; gap:16px; flex-wrap:wrap;">
    <div>
        <h1 class="page-title">Contrôle interne</h1>
        <div class="ctrl-sous-titre">
            <span class="ctrl-mono">{{ $c->numero }}</span>
            @if($producteur)
                <span><i data-lucide="user" style="width:14px;height:14px"></i> <a href="{{ route('producteurs.show', $producteur) }}">{{ $nomDe($producteur) }}</a></span>
            @endif
            @if($c->campagne)
                <span><i data-lucide="calendar-range" style="width:14px;height:14px"></i> Campagne {{ $c->campagne }}</span>
            @endif
            @if($date)
                <span><i data-lucide="clock" style="width:14px;height:14px"></i> {{ $date->format('d/m/Y à H:i') }}</span>
            @endif
        </div>
    </div>
    <div class="header-actions" style="display:flex; gap:10px; flex-wrap:wrap;">
        <a href="{{ route('controles.index') }}" class="btn-secondary-custom">
            <i data-lucide="arrow-left" style="width:16px;height:16px"></i> Liste
        </a>
        <button type="button" class="btn-primary-custom" onclick="window.print()">
            <i data-lucide="printer" style="width:16px;height:16px"></i> Imprimer la fiche
        </button>
    </div>
</div>

{{-- ── Verdict ─────────────────────────────────────────── --}}
@if(! $aQuestionnaire)
    <div class="ctrl-verdict ctrl-verdict--vide">
        <div class="ctrl-verdict-icone"><i data-lucide="file-question" style="width:20px;height:20px"></i></div>
        <div>
            <div class="ctrl-verdict-titre">Questionnaire non transmis</div>
            <div class="ctrl-verdict-texte">Ce contrôle a été enregistré sans les réponses du questionnaire (saisie depuis l'administration ou ancienne version de l'application mobile).</div>
        </div>
    </div>
@elseif($nbNc === 0)
    <div class="ctrl-verdict ctrl-verdict--ok">
        <div class="ctrl-verdict-icone"><i data-lucide="shield-check" style="width:20px;height:20px"></i></div>
        <div>
            <div class="ctrl-verdict-titre">Conforme sur les {{ $nbPoints }} points de contrôle</div>
            <div class="ctrl-verdict-texte">Le contrôleur n'a relevé aucune non-conformité sur cette parcelle.</div>
        </div>
    </div>
@else
    <div class="ctrl-verdict ctrl-verdict--nc">
        <div class="ctrl-verdict-icone"><i data-lucide="triangle-alert" style="width:20px;height:20px"></i></div>
        <div>
            <div class="ctrl-verdict-titre">{{ $nbNc }} non-conformité{{ $nbNc > 1 ? 's' : '' }} relevée{{ $nbNc > 1 ? 's' : '' }}
                @if($nbSuivis) · {{ $nbSuivis }} point{{ $nbSuivis > 1 ? 's' : '' }} à suivre @endif
            </div>
            <div class="ctrl-verdict-texte">{{ implode(' · ', array_map(fn ($p) => $p['numero'] . '. ' . $p['titre'], $nonConformes)) }}</div>
        </div>
    </div>
@endif

{{-- ── Chiffres clés ───────────────────────────────────── --}}
<div class="ctrl-chiffres">
    <div class="ctrl-chiffre">
        <div class="ctrl-chiffre-haut">
            <div class="ctrl-chiffre-icone"><i data-lucide="list-checks" style="width:20px;height:20px"></i></div>
            <div>
                <div class="ctrl-chiffre-valeur">{{ $aQuestionnaire ? $nbConformes . ' / ' . $nbPoints : '—' }}</div>
                <div class="ctrl-chiffre-libelle">Points conformes</div>
            </div>
        </div>
        @if($aQuestionnaire)
            <div class="ctrl-barre" title="{{ $taux }} %"><span style="width: {{ $taux }}%"></span></div>
        @endif
    </div>
    <div class="ctrl-chiffre">
        <div class="ctrl-chiffre-haut">
            <div class="ctrl-chiffre-icone" style="{{ $nbNc ? 'background:#FEF3C7;color:#B45309' : '' }}"><i data-lucide="triangle-alert" style="width:20px;height:20px"></i></div>
            <div>
                <div class="ctrl-chiffre-valeur">{{ $aQuestionnaire ? $nbNc : '—' }}</div>
                <div class="ctrl-chiffre-libelle">Non-conformités</div>
            </div>
        </div>
    </div>
    <div class="ctrl-chiffre">
        <div class="ctrl-chiffre-haut">
            <div class="ctrl-chiffre-icone" style="{{ $nbSuivis ? 'background:#EFF6FF;color:#2563EB' : '' }}"><i data-lucide="calendar-clock" style="width:20px;height:20px"></i></div>
            <div>
                <div class="ctrl-chiffre-valeur">{{ $aQuestionnaire ? $nbSuivis : '—' }}</div>
                <div class="ctrl-chiffre-libelle">Actions avec suivi</div>
            </div>
        </div>
    </div>
    <div class="ctrl-chiffre">
        <div class="ctrl-chiffre-haut">
            <div class="ctrl-chiffre-icone"><i data-lucide="sprout" style="width:20px;height:20px"></i></div>
            <div>
                <div class="ctrl-chiffre-valeur">{{ $ha($c->superficie_bio, 3) ?? '—' }}</div>
                <div class="ctrl-chiffre-libelle">Superficie dédiée au bio</div>
            </div>
        </div>
    </div>
</div>

<div class="ctrl-grille">
    {{-- ══ Colonne principale ══ --}}
    <div class="ctrl-colonne">

        {{-- Constats (partie 1) --}}
        <div class="card ctrl-carte">
            <div class="card-header">
                <h3 class="card-title ctrl-carte-titre"><i data-lucide="clipboard-list" style="width:18px;height:18px"></i> Constats du contrôleur</h3>
                @if($aQuestionnaire && $nbNc > 0 && $nbNc < $nbPoints)
                    <div class="ctrl-filtre" role="group" aria-label="Filtrer les points">
                        <button type="button" data-filtre="tous" aria-pressed="true">Tous ({{ $nbPoints }})</button>
                        <button type="button" data-filtre="nc" aria-pressed="false">Non conformes ({{ $nbNc }})</button>
                    </div>
                @endif
            </div>
            <div class="card-body">
                @if(! $aQuestionnaire)
                    <div class="empty-state" style="padding:36px 16px">
                        <div class="empty-icon"><i data-lucide="clipboard-x" style="width:24px;height:24px"></i></div>
                        <div class="empty-title" style="font-size:.95rem">Aucune réponse enregistrée</div>
                    </div>
                @else
                    <div id="ctrl-points">
                        @foreach($points as $p)
                            <div class="ctrl-point {{ $p['conforme'] ? '' : 'ctrl-point--nc' }}" data-conforme="{{ $p['conforme'] ? 1 : 0 }}">
                                <div class="ctrl-num">{{ $p['numero'] }}</div>
                                <div class="ctrl-corps">
                                    <div class="ctrl-ligne-titre">
                                        <span class="ctrl-titre">{{ $p['titre'] }}</span>
                                        @if($p['conforme'])
                                            <span class="ctrl-statut ctrl-statut--ok"><i data-lucide="check" style="width:13px;height:13px"></i> Conforme</span>
                                        @else
                                            <span class="ctrl-statut ctrl-statut--nc"><i data-lucide="triangle-alert" style="width:13px;height:13px"></i> Non conforme</span>
                                        @endif
                                    </div>
                                    <div class="ctrl-question">{{ $p['question'] }}</div>
                                    @if($p['commentaires'])
                                        <ul class="ctrl-commentaires">
                                            @foreach($p['commentaires'] as $commentaire)
                                                <li><i data-lucide="message-square-text" style="width:14px;height:14px"></i> <span>{{ $commentaire }}</span></li>
                                            @endforeach
                                        </ul>
                                    @else
                                        <div class="ctrl-sans">Aucun commentaire du contrôleur</div>
                                    @endif
                                </div>
                            </div>
                        @endforeach
                    </div>
                @endif
            </div>
        </div>

        {{-- Plan d'actions (partie 2) --}}
        @if($aQuestionnaire)
        <div class="card ctrl-carte">
            <div class="card-header">
                <h3 class="card-title ctrl-carte-titre"><i data-lucide="list-todo" style="width:18px;height:18px"></i> Plan d'actions correctives</h3>
                <span class="ctrl-compte">{{ $nbNc }} point{{ $nbNc > 1 ? 's' : '' }}</span>
            </div>
            <div class="card-body">
                @if($nbNc === 0)
                    <p class="ctrl-sans" style="margin:10px 0 0">Aucune non-conformité : pas d'action corrective à mener.</p>
                @else
                    <div class="ctrl-table-defile">
                        <table class="ctrl-table">
                            <thead>
                                <tr><th>Point</th><th>Action(s)</th><th>Responsable(s)</th><th>Délai</th><th>Suivi</th></tr>
                            </thead>
                            <tbody>
                                @foreach($nonConformes as $p)
                                    @php
                                        $echeance = ($p['delai'] && $c->created_at) ? $c->created_at->copy()->addDays($p['delai']) : null;
                                        $depassee = $echeance && $p['suivi'] && $echeance->isPast();
                                    @endphp
                                    <tr>
                                        <td style="min-width:150px"><strong>{{ $p['numero'] }}. {{ $p['titre'] }}</strong></td>
                                        <td style="min-width:220px">
                                            @if(count($p['actions']) === 1)
                                                {{ $p['actions'][0] }}
                                            @elseif($p['actions'])
                                                <ul style="list-style:disc">@foreach($p['actions'] as $action)<li>{{ $action }}</li>@endforeach</ul>
                                            @else
                                                <span class="ctrl-vide">Non renseignée</span>
                                            @endif
                                        </td>
                                        <td>
                                            @forelse($p['responsables'] as $responsable)
                                                <span class="ctrl-tag">{{ $responsable }}</span>
                                            @empty
                                                <span class="ctrl-vide">—</span>
                                            @endforelse
                                        </td>
                                        <td style="white-space:nowrap">
                                            @if($p['delai'])
                                                {{ $p['delai'] }} jour{{ $p['delai'] > 1 ? 's' : '' }}
                                                <span class="ctrl-echeance {{ $depassee ? 'ctrl-echeance--depassee' : '' }}">{{ $depassee ? 'Dépassé le' : 'Avant le' }} {{ $echeance->format('d/m/Y') }}</span>
                                            @else
                                                <span class="ctrl-vide">—</span>
                                            @endif
                                        </td>
                                        <td>
                                            @if($p['suivi'])
                                                <span class="ctrl-statut" style="background:#DBEAFE;color:#1D4ED8">Oui</span>
                                            @else
                                                <span class="ctrl-vide">Non</span>
                                            @endif
                                        </td>
                                    </tr>
                                @endforeach
                            </tbody>
                        </table>
                    </div>
                @endif
            </div>
        </div>
        @endif

        {{-- Autres cultures (point 14) --}}
        @if($aQuestionnaire || $autres)
        <div class="card ctrl-carte">
            <div class="card-header">
                <h3 class="card-title ctrl-carte-titre"><i data-lucide="wheat" style="width:18px;height:18px"></i> Autres cultures conventionnelles</h3>
                @if($autres)<span class="ctrl-compte">{{ count($autres) }} · {{ $ha($surfaceAutres) }}</span>@endif
            </div>
            <div class="card-body">
                @if(! $autres)
                    <p class="ctrl-sans" style="margin:10px 0 0">Aucune autre culture conventionnelle déclarée par le producteur.</p>
                @else
                    <div class="ctrl-table-defile">
                        <table class="ctrl-table">
                            <thead><tr><th>Culture</th><th>Superficie</th><th>Observations du contrôleur</th></tr></thead>
                            <tbody>
                                @foreach($autres as $a)
                                    <tr>
                                        <td><strong>{{ $a['culture_label'] ?? 'Culture' }}</strong></td>
                                        <td style="white-space:nowrap">{{ $ha($a['superficie'] ?? null) ?? '—' }}</td>
                                        <td>
                                            @forelse((array) ($a['commentaires'] ?? []) as $obs)
                                                <span class="ctrl-tag ctrl-tag--alerte">{{ $obs }}</span>
                                            @empty
                                                <span class="ctrl-vide">Aucune observation</span>
                                            @endforelse
                                        </td>
                                    </tr>
                                @endforeach
                            </tbody>
                        </table>
                    </div>
                @endif
            </div>
        </div>
        @endif
    </div>

    {{-- ══ Colonne latérale ══ --}}
    <div class="ctrl-colonne">
        <div class="card ctrl-carte">
            <div class="card-header">
                <h3 class="card-title ctrl-carte-titre"><i data-lucide="info" style="width:18px;height:18px"></i> Informations</h3>
            </div>
            <div class="card-body">
                <dl class="ctrl-liste">
                    <div class="ctrl-ligne"><dt>Producteur</dt><dd>
                        @if($producteur)<a href="{{ route('producteurs.show', $producteur) }}">{{ $nomDe($producteur) }}</a>@else<span class="ctrl-vide">—</span>@endif
                    </dd></div>
                    @if($producteur?->code)
                        <div class="ctrl-ligne"><dt>Code producteur</dt><dd class="ctrl-mono">{{ $producteur->code }}</dd></div>
                    @endif
                    <div class="ctrl-ligne"><dt>Parcelle</dt><dd>
                        @if($c->parcelle)<a href="{{ route('parcelles.show', $c->parcelle) }}">Parcelle #{{ $c->parcelle->indice ?? $c->parcelle->id }}</a>@else<span class="ctrl-vide">—</span>@endif
                    </dd></div>
                    <div class="ctrl-ligne"><dt>Culture certifiée</dt><dd>{{ $c->culture?->nom ?? '—' }}</dd></div>
                    <div class="ctrl-ligne"><dt>Village</dt><dd>{{ $c->village?->nom ?? '—' }}</dd></div>
                    <div class="ctrl-ligne"><dt>Organisation</dt><dd>
                        @if($c->organisation)<a href="{{ route('organisations.show', $c->organisation) }}">{{ $c->organisation->nom }}</a>@else<span class="ctrl-vide">—</span>@endif
                    </dd></div>
                    <div class="ctrl-ligne"><dt>Contrôleur</dt><dd>{{ $nomDe($c->controleur) ?: 'Non assigné' }}</dd></div>
                    <div class="ctrl-ligne"><dt>Campagne</dt><dd>{{ $c->campagne ?: '—' }}</dd></div>
                    <div class="ctrl-ligne"><dt>Reçu le</dt><dd>{{ $date?->format('d/m/Y à H:i') ?? '—' }}</dd></div>
                </dl>
            </div>
        </div>

        <div class="card ctrl-carte">
            <div class="card-header">
                <h3 class="card-title ctrl-carte-titre"><i data-lucide="ruler" style="width:18px;height:18px"></i> Superficies</h3>
            </div>
            <div class="card-body">
                <dl class="ctrl-liste">
                    <div class="ctrl-ligne"><dt>Superficie de la parcelle</dt><dd>{!! $ha($superficieParcelle) ? e($ha($superficieParcelle)) : '<span class="ctrl-vide">Non renseignée</span>' !!}</dd></div>
                    <div class="ctrl-ligne"><dt>Dédiée au bio (déclarée)</dt><dd>{!! $ha($c->superficie_bio, 3) ? e($ha($c->superficie_bio, 3)) : '<span class="ctrl-vide">Non renseignée</span>' !!}</dd></div>
                    @if($autres)
                        <div class="ctrl-ligne"><dt>Autres cultures conventionnelles</dt><dd>{{ $ha($surfaceAutres) }}</dd></div>
                    @endif
                </dl>
                @if($superficieParcelle && $c->superficie_bio && (float) $c->superficie_bio > (float) $superficieParcelle)
                    <div class="ctrl-avertissement">
                        <i data-lucide="triangle-alert" style="width:16px;height:16px;flex-shrink:0"></i>
                        <span>La superficie bio déclarée dépasse la superficie enregistrée de la parcelle.</span>
                    </div>
                @endif
            </div>
        </div>

        <div class="card ctrl-carte">
            <div class="card-header">
                <h3 class="card-title ctrl-carte-titre"><i data-lucide="pen-line" style="width:18px;height:18px"></i> Signatures</h3>
            </div>
            <div class="card-body">
                <div class="ctrl-signature-legende">Producteur{{ $producteur ? ' — ' . $nomDe($producteur) : '' }}</div>
                <div class="ctrl-signature">
                    @if($signatureProducteur)
                        <img src="{{ $signatureProducteur }}" alt="Signature du producteur">
                    @else
                        <div class="ctrl-signature-absente">Le producteur n'a pas signé.</div>
                    @endif
                </div>
                <div class="ctrl-signature-legende">Contrôleur{{ $c->controleur ? ' — ' . $nomDe($c->controleur) : '' }}</div>
                <div class="ctrl-signature">
                    @if($signatureControleur)
                        <img src="{{ $signatureControleur }}" alt="Signature du contrôleur">
                    @else
                        <div class="ctrl-signature-absente">Aucune signature enregistrée dans le profil du contrôleur.</div>
                    @endif
                </div>
            </div>
        </div>
    </div>
</div>
@endsection

@push('scripts')
<script>
    // Filtre « Tous / Non conformes » des constats
    document.querySelectorAll('.ctrl-filtre button').forEach(function (bouton) {
        bouton.addEventListener('click', function () {
            var nc = bouton.dataset.filtre === 'nc';
            document.querySelectorAll('.ctrl-filtre button').forEach(function (b) { b.setAttribute('aria-pressed', b === bouton ? 'true' : 'false'); });
            document.querySelectorAll('#ctrl-points .ctrl-point').forEach(function (p) { p.hidden = nc && p.dataset.conforme === '1'; });
        });
    });
</script>
@endpush
