{{-- Une activité envoyée depuis le mobile. Variables : $a (Activite), $vueAvant (int), $compact (bool) --}}
@php
    $nouveau = $a->id > ($vueAvant ?? PHP_INT_MAX) && (int) $a->user_id !== (int) auth()->id();
    $lien = $a->lien();
    $precision = $a->precision();
    $quand = $a->created_at?->copy()->locale('fr');
@endphp
<{{ $lien ? 'a' : 'div' }} @if($lien) href="{{ $lien }}" @endif class="act-item {{ $nouveau ? 'act-nouveau' : '' }} {{ ($compact ?? false) ? 'act-compact' : '' }}">
    <span class="act-icone" style="background: {{ $a->fond() }}; color: {{ $a->couleur() }};">
        <i data-lucide="{{ $a->icone() }}" style="width:16px;height:16px"></i>
    </span>
    <span class="act-texte">
        <span class="act-phrase"><strong>{{ $a->nomActeur() }}</strong> {{ $a->phrase() }} <strong class="act-objet">{{ $a->libelle }}</strong></span>
        <span class="act-meta">
            @if($compact ?? false)
                {{ $quand && $quand->diffInSeconds(now(), true) < 60 ? 'à l\'instant' : $quand?->diffForHumans() }}
            @else
                {{ $quand?->format('H:i') }}
            @endif
            @if($precision)
                · <span class="{{ $a->estAlerte() ? 'act-alerte' : 'act-ok' }}">{{ $precision }}</span>
            @endif
        </span>
    </span>
    @if($nouveau)
        <span class="act-point" title="Nouveau"></span>
    @elseif($lien && ! ($compact ?? false))
        <i data-lucide="chevron-right" class="act-fleche" style="width:16px;height:16px"></i>
    @endif
</{{ $lien ? 'a' : 'div' }}>
