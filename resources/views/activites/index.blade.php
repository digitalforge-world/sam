@extends('layouts.app')
@section('title', 'Activité terrain')

@section('breadcrumb')
    <li class="breadcrumb-item"><a href="{{ route('dashboard') }}">Accueil</a></li>
    <li class="breadcrumb-item current">Activité terrain</li>
@endsection

@push('styles')
<style>
    .journal-entete-chiffres { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 10px; }
    .journal-puce { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; background: #F3F4F6; color: #374151; }
    .journal-puce-nouveau { background: #DCFCE7; color: #166534; }
    .journal-filtres { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 18px; }
    .journal-filtres select { height: 40px; padding: 0 36px 0 12px; border-radius: 10px; border: 1px solid var(--color-border-strong); font-family: inherit; font-size: 14px; min-width: 200px; cursor: pointer; appearance: none; -webkit-appearance: none;
        background: #fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236B7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center; }
    .journal-filtres select:focus { outline: none; border-color: var(--color-primary); box-shadow: 0 0 0 3px rgba(27, 107, 74, .15); }
    .journal-jour { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--color-text-secondary); margin: 22px 4px 8px; }
    .journal-jour:first-child { margin-top: 0; }
    .journal-carte { background: #fff; border: 1px solid var(--color-border); border-radius: 16px; padding: 6px; box-shadow: var(--shadow-sm); }
    .journal-carte .act-item + .act-item { margin-top: 2px; }
</style>
@endpush

@section('content')
<div class="page-header" style="align-items:flex-start; gap:16px; flex-wrap:wrap;">
    <div>
        <h1 class="page-title">Activité terrain</h1>
        <p class="page-subtitle">Tout ce que les contrôleurs envoient au serveur depuis l'application mobile.</p>
        @if($disponible)
        <div class="journal-entete-chiffres">
            <span class="journal-puce"><i data-lucide="calendar-check" style="width:14px;height:14px"></i> {{ $aujourdhui }} envoi{{ $aujourdhui > 1 ? 's' : '' }} aujourd'hui</span>
            @php $nouveaux = $activites->getCollection()->filter(fn ($a) => $a->id > $vueAvant && (int) $a->user_id !== (int) auth()->id())->count(); @endphp
            @if($nouveaux)
                <span class="journal-puce journal-puce-nouveau"><i data-lucide="sparkles" style="width:14px;height:14px"></i> {{ $nouveaux }} nouveau{{ $nouveaux > 1 ? 'x' : '' }} depuis votre dernière visite</span>
            @endif
        </div>
        @endif
    </div>
</div>

@if(! $disponible)
    <div class="card" style="border:1px solid #FDE68A; background:#FFFBEB;">
        <div style="display:flex; gap:12px; align-items:flex-start;">
            <i data-lucide="database" style="width:22px;height:22px;color:#B45309;flex-shrink:0"></i>
            <div>
                <strong style="color:#92400E;">Le journal n'est pas encore installé sur ce serveur.</strong>
                <p style="margin:6px 0 0; color:#92400E;">Lancez la mise à jour de la base de données : <code>php artisan migrate --force</code></p>
            </div>
        </div>
    </div>
@else
    <form method="GET" action="{{ route('activites.index') }}" class="journal-filtres">
        <select name="controleur" aria-label="Contrôleur" onchange="this.form.submit()">
            <option value="">Tous les contrôleurs</option>
            @foreach($controleurs as $c)
                <option value="{{ $c->id }}" @selected((string) request('controleur') === (string) $c->id)>{{ trim($c->name . ' ' . $c->prenom) }}</option>
            @endforeach
        </select>
        <select name="type" aria-label="Type d'envoi" onchange="this.form.submit()">
            <option value="">Tous les envois</option>
            @foreach(\App\Models\Activite::TYPES as $cle => $libelle)
                <option value="{{ $cle }}" @selected(request('type') === $cle)>{{ $libelle }}</option>
            @endforeach
        </select>
        @if(request()->filled('controleur') || request()->filled('type'))
            <a href="{{ route('activites.index') }}" class="btn-secondary-custom"><i data-lucide="x" style="width:15px;height:15px"></i> Effacer les filtres</a>
        @endif
        <noscript><button type="submit" class="btn-primary-custom">Filtrer</button></noscript>
    </form>

    @if($activites->isEmpty())
        <div class="card">
            <div class="empty-state">
                <div class="empty-icon"><i data-lucide="bell-off" style="width:24px;height:24px"></i></div>
                <div class="empty-title">Aucun envoi pour le moment</div>
                <div class="empty-text">Les contrôles, identifications et autres saisies des contrôleurs apparaîtront ici dès leur arrivée sur le serveur.</div>
            </div>
        </div>
    @else
        @foreach($activites->getCollection()->groupBy(fn ($a) => $a->created_at->toDateString()) as $jour => $groupe)
            @php
                $date = \Carbon\Carbon::parse($jour)->locale('fr');
                $libelleJour = $date->isToday() ? "Aujourd'hui" : ($date->isYesterday() ? 'Hier' : ucfirst($date->translatedFormat('l j F Y')));
            @endphp
            <div class="journal-jour">{{ $libelleJour }}</div>
            <div class="journal-carte">
                @foreach($groupe as $a)
                    @include('activites._item', ['a' => $a, 'vueAvant' => $vueAvant, 'compact' => false])
                @endforeach
            </div>
        @endforeach

        <div class="pagination-wrapper" style="margin-top:18px;">{{ $activites->links() }}</div>
    @endif
@endif
@endsection
