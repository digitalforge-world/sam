@extends('layouts.app')
@section('title', 'Identifications')
@section('breadcrumb')<li class="breadcrumb-item"><a href="{{ route('dashboard') }}">Accueil</a></li><li class="breadcrumb-item current">Identifications</li>@endsection
@section('content')
@php
    $statutActif = request('statut');
    $onglets = [
        ''           => ['label' => 'Toutes',     'count' => $counts->sum()],
        'EN_ATTENTE' => ['label' => 'À valider',  'count' => $counts['EN_ATTENTE'] ?? 0],
        'REJETE'     => ['label' => 'Rejetées',   'count' => $counts['REJETE'] ?? 0],
        'APPROUVE'   => ['label' => 'Approuvées', 'count' => $counts['APPROUVE'] ?? 0],
    ];
@endphp
<div class="page-header">
    <div><h1 class="page-title">Identifications</h1><p class="page-subtitle">{{ $identifications->total() }} identifications</p></div>
    @can('identifications.create')<a href="{{ route('identifications.create') }}" class="btn-primary-custom"><i data-lucide="plus" style="width:16px;height:16px"></i> Nouvelle</a>@endcan
</div>

<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
    @foreach($onglets as $valeur => $onglet)
        @php $actif = (string) $statutActif === (string) $valeur; @endphp
        <a href="{{ route('identifications.index', array_filter(['statut' => $valeur, 'campagne' => request('campagne')])) }}"
           style="display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;font-size:13px;font-weight:600;text-decoration:none;border:1px solid {{ $actif ? 'var(--color-primary)' : 'var(--color-border)' }};background:{{ $actif ? 'var(--color-primary)' : '#fff' }};color:{{ $actif ? '#fff' : 'var(--color-text-primary)' }}">
            {{ $onglet['label'] }}
            <span style="min-width:22px;text-align:center;padding:1px 7px;border-radius:999px;font-size:12px;background:{{ $actif ? 'rgba(255,255,255,.25)' : ($valeur === 'EN_ATTENTE' && $onglet['count'] > 0 ? '#FEF3C7' : '#F3F4F6') }};color:{{ $actif ? '#fff' : ($valeur === 'EN_ATTENTE' && $onglet['count'] > 0 ? '#B45309' : 'var(--color-text-secondary)') }}">{{ $onglet['count'] }}</span>
        </a>
    @endforeach
</div>

<div class="card">
    @if($identifications->count())
    <div style="overflow-x:auto">
        <table class="data-table">
            <thead><tr><th>Numéro</th><th>Producteur</th><th>Campagne</th><th class="numeric">Superficie</th><th>Statut</th><th>Contrôleur</th><th>Date</th><th class="actions">Actions</th></tr></thead>
            <tbody>
                @foreach($identifications as $i)
                <tr>
                    <td class="code">{{ $i->numero }}</td>
                    <td style="font-weight:600">{{ $i->producteur->nom }} {{ $i->producteur->prenom }}</td>
                    <td>{{ $i->campagne }}</td>
                    <td class="numeric">{{ $i->superficie ? number_format($i->superficie, 2) : '—' }}</td>
                    <td>
                        @if($i->statut === 'APPROUVE')<span class="badge-status badge-bio">Approuvée</span>
                        @elseif($i->statut === 'REJETE')<span class="badge-status badge-error" title="{{ $i->motif_rejet }}">Rejetée</span>
                        @else<span class="badge-status badge-ok">En attente</span>@endif
                        @if($i->statut === 'EN_ATTENTE' && ($i->soumissions ?? 1) > 1)
                            <span class="badge-status badge-info" title="Corrigée par le contrôleur après un rejet">Corrigée · {{ $i->soumissions }}e envoi</span>
                        @endif
                    </td>
                    <td>{{ $i->controleur?->name ?? '—' }}</td>
                    <td>{{ ($i->resoumis_le ?? $i->created_at)->format('d/m/Y') }}</td>
                    <td class="actions">
                        <a href="{{ route('identifications.show', $i) }}" class="btn-icon-sm btn-icon-primary" title="Voir"><i data-lucide="eye" style="width:14px;height:14px"></i></a>
                        <a href="{{ route('identifications.edit', $i) }}" class="btn-icon-sm btn-icon-secondary" title="Modifier"><i data-lucide="edit-3" style="width:14px;height:14px"></i></a>

                        @can('identifications.approve')
                        @if($i->statut === 'EN_ATTENTE')
                        <form method="POST" action="{{ route('identifications.approve', $i) }}" style="display:inline" data-confirm="Elle sera validée comme conforme (OK). Le contrôleur verra la décision dans son application." data-confirm-titre="Approuver cette identification ?" data-confirm-bouton="Approuver" data-confirm-ton="succes">
                            @csrf @method('PATCH')
                            <input type="hidden" name="statut" value="APPROUVE">
                            <button class="btn-icon-sm" style="background-color: var(--color-success); color: white;" title="Approuver"><i data-lucide="check" style="width:14px;height:14px"></i></button>
                        </form>
                        {{-- Le rejet exige un motif : il se fait depuis la page de détail --}}
                        <a href="{{ route('identifications.show', $i) }}#validation" class="btn-icon-sm btn-icon-danger" title="Rejeter (motif obligatoire)"><i data-lucide="x" style="width:14px;height:14px"></i></a>
                        @endif
                        @endcan

                        <form method="POST" action="{{ route('identifications.destroy', $i) }}" style="display:inline" data-confirm="Cette action est définitive." data-confirm-titre="Supprimer cette identification ?" data-confirm-bouton="Supprimer" data-confirm-ton="suppression">
                            @csrf @method('DELETE')
                            <button class="btn-icon-sm btn-icon-danger" title="Supprimer"><i data-lucide="trash-2" style="width:14px;height:14px"></i></button>
                        </form>
                    </td>
                </tr>
                @endforeach
            </tbody>
        </table>
    </div>
    <div class="pagination-wrapper">{{ $identifications->links() }}</div>
    @else <div class="empty-state"><div class="empty-icon">📋</div><div class="empty-title">Aucune identification</div></div> @endif
</div>
@endsection
