{{-- Liste courte de la cloche. Variables : $activites, $vueAvant --}}
@forelse($activites as $a)
    @include('activites._item', ['a' => $a, 'vueAvant' => $vueAvant, 'compact' => true])
@empty
    <div class="act-vide">
        <i data-lucide="bell-off" style="width:22px;height:22px"></i>
        <span>Aucun envoi des contrôleurs pour le moment.</span>
    </div>
@endforelse
