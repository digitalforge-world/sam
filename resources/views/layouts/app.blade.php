<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    {{-- Favicons --}}
    <link rel="icon" type="image/png" href="/logo-fav.png?v=4">
    <link rel="apple-touch-icon" href="/logo-fav.png?v=4">

    <title>@yield('title', 'Tableau de bord') — {{ config('app.name', 'OFCA') }}</title>

    {{-- Fonts --}}
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link
        href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
        rel="stylesheet">

    {{-- Lucide Icons --}}
    <script src="https://unpkg.com/lucide@latest"></script>

    {{-- Vite CSS --}}
    @vite(['resources/css/app.css', 'resources/css/theme.css', 'resources/js/app.js'])

    @include('activites._styles')
    @stack('styles')
</head>

@php
    // Cloche « Activité terrain » : réservée à l'administration (le profil utilise aussi cette mise en page).
    // Si le serveur sert une ancienne liste de routes en cache (php artisan route:cache), les routes du
    // journal manquent : on masque la cloche et le menu au lieu de faire planter toute l'administration.
    $estAdmin = (auth()->user()?->hasRole('admin') ?? false)
        && \Illuminate\Support\Facades\Route::has(['activites.index', 'activites.compteur', 'activites.vues']);
    $cloche = $estAdmin ?\App\Models\Activite::pourLaCloche(auth()->user()) : ['disponible' => false, 'non_vues' => 0, 'recentes' => collect()];
    $nonVues = $cloche['non_vues'];
@endphp

<body>
    <div class="app-wrapper">

        {{-- ── Sidebar ────────────────────────────────── --}}
        <aside class="app-sidebar" id="sidebar">
            <a href="{{ route('dashboard') }}" class="sidebar-logo">
                <img src="{{ asset('assets/img/logo-ofca.png') }}" alt="OFCA Logo"
                    style="height: 48px; width: auto; margin-right: 10px;">

            </a>

            {{-- Main menu --}}
            <div class="menu-section">Navigation</div>
            <ul style="list-style:none;padding:0;margin:0;">
                <li class="menu-item">
                    <a href="{{ route('dashboard') }}"
                        class="menu-link {{ request()->routeIs('dashboard') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="layout-dashboard"
                                style="width:18px;height:18px"></i></span>
                        Tableau de bord
                    </a>
                </li>
            </ul>

            {{-- Géographie --}}
            <div class="menu-section">Géographie</div>
            <ul style="list-style:none;padding:0;margin:0;">
                <li class="menu-item">
                    <a href="{{ route('areas.regions.index') }}"
                        class="menu-link {{ request()->routeIs('areas.regions.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="globe" style="width:18px;height:18px"></i></span>
                        Régions
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('areas.prefectures.index') }}"
                        class="menu-link {{ request()->routeIs('areas.prefectures.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="building-2" style="width:18px;height:18px"></i></span>
                        Préfectures
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('areas.communes.index') }}"
                        class="menu-link {{ request()->routeIs('areas.communes.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="map" style="width:18px;height:18px"></i></span>
                        Communes
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('areas.cantons.index') }}"
                        class="menu-link {{ request()->routeIs('areas.cantons.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="map-pin" style="width:18px;height:18px"></i></span>
                        Cantons
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('areas.villages.index') }}"
                        class="menu-link {{ request()->routeIs('areas.villages.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="home" style="width:18px;height:18px"></i></span>
                        Villages
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('areas.zones.index') }}"
                        class="menu-link {{ request()->routeIs('areas.zones.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="target" style="width:18px;height:18px"></i></span>
                        Zones
                    </a>
                </li>
            </ul>

            {{-- Production --}}
            <div class="menu-section">Production</div>
            <ul style="list-style:none;padding:0;margin:0;">
                <li class="menu-item">
                    <a href="{{ route('organisations.index') }}"
                        class="menu-link {{ request()->routeIs('organisations.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="users" style="width:18px;height:18px"></i></span>
                        Organisations
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('producteurs.index') }}"
                        class="menu-link {{ request()->routeIs('producteurs.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="user" style="width:18px;height:18px"></i></span>
                        Producteurs
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('cultures.index') }}"
                        class="menu-link {{ request()->routeIs('cultures.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="sprout" style="width:18px;height:18px"></i></span>
                        Cultures
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('parcelles.index') }}"
                        class="menu-link {{ request()->routeIs('parcelles.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="land-plot" style="width:18px;height:18px"></i></span>
                        Parcelles
                    </a>
                </li>
            </ul>

            {{-- Certification --}}
            <div class="menu-section">Certification</div>
            <ul style="list-style:none;padding:0;margin:0;">
                <li class="menu-item">
                    <a href="{{ route('identifications.index') }}"
                        class="menu-link {{ request()->routeIs('identifications.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="file-check" style="width:18px;height:18px"></i></span>
                        Identifications
                        @php $identificationsAValider = \App\Models\Identification::where('statut', 'EN_ATTENTE')->count(); @endphp
                        @if($identificationsAValider > 0)
                            <span title="{{ $identificationsAValider }} à valider" style="margin-left:auto;min-width:20px;padding:1px 7px;border-radius:999px;background:#F59E0B;color:#1A1D23;font-size:11px;font-weight:700;text-align:center;">{{ $identificationsAValider }}</span>
                        @endif
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('controles.index') }}"
                        class="menu-link {{ request()->routeIs('controles.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="clipboard-check"
                                style="width:18px;height:18px"></i></span>
                        Contrôles
                    </a>
                </li>
                @if($estAdmin)
                <li class="menu-item">
                    <a href="{{ route('activites.index') }}"
                        class="menu-link {{ request()->routeIs('activites.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="activity" style="width:18px;height:18px"></i></span>
                        Activité terrain
                        <span id="menu-activites-badge" title="{{ $nonVues }} nouvelle(s)" @if(! $nonVues) hidden @endif
                            style="margin-left:auto;min-width:20px;padding:1px 7px;border-radius:999px;background:#DC2626;color:#fff;font-size:11px;font-weight:700;text-align:center;">{{ $nonVues > 99 ? '99+' : $nonVues }}</span>
                    </a>
                </li>
                @endif
                <li class="menu-item">
                    <a href="{{ route('carte.index') }}"
                        class="menu-link {{ request()->routeIs('carte.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="map" style="width:18px;height:18px"></i></span>
                        Carte
                    </a>
                </li>
            </ul>

            {{-- Admin --}}
            @role('admin')
            <div class="menu-section">Administration</div>
            <ul style="list-style:none;padding:0;margin:0;">
                <li class="menu-item">
                    <a href="{{ route('users.index') }}"
                        class="menu-link {{ request()->routeIs('users.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="users-round" style="width:18px;height:18px"></i></span>
                        Utilisateurs
                    </a>
                </li>
                <li class="menu-item">
                    <a href="{{ route('parametres.index') }}"
                        class="menu-link {{ request()->routeIs('parametres.*') ? 'active' : '' }}">
                        <span class="menu-icon"><i data-lucide="settings" style="width:18px;height:18px"></i></span>
                        Paramètres
                    </a>
                </li>
            </ul>
            @endrole
        </aside>

        {{-- ── Overlay for mobile ─────────────────────── --}}
        <div class="sidebar-overlay" id="sidebar-overlay" onclick="toggleSidebar()"></div>

        {{-- ── Main ───────────────────────────────────── --}}
        <div class="app-main">

            {{-- Topbar --}}
            <header class="app-topbar">
                <div style="display:flex;align-items:center;gap:12px;">
                    <button class="sidebar-toggle" onclick="toggleSidebar()">☰</button>
                    <nav class="breadcrumb">
                        @yield('breadcrumb')
                    </nav>
                </div>
                <div class="topbar-actions">
                    @if($estAdmin)
                    <div class="cloche" id="cloche" data-dernier="{{ (int) ($cloche['recentes']->first()?->id ?? 0) }}"
                        data-url="{{ route('activites.compteur') }}" data-url-vues="{{ route('activites.vues') }}">
                        <button type="button" class="cloche-bouton" id="cloche-bouton" aria-haspopup="true" aria-expanded="false"
                            aria-controls="cloche-panneau" title="Activité des contrôleurs">
                            <i data-lucide="bell" style="width:19px;height:19px"></i>
                            <span class="cloche-badge" id="cloche-badge" @if(! $nonVues) hidden @endif>{{ $nonVues > 99 ? '99+' : $nonVues }}</span>
                        </button>
                        <div class="cloche-panneau" id="cloche-panneau" hidden>
                            <div class="cloche-entete">
                                <strong>Activité terrain</strong>
                                <button type="button" class="cloche-tout-lu" id="cloche-tout-lu">Tout marquer comme lu</button>
                            </div>
                            <div class="cloche-liste" id="cloche-liste">
                                @include('activites._liste', ['activites' => $cloche['recentes'], 'vueAvant' => (int) auth()->user()->activite_vue_id])
                            </div>
                            <a class="cloche-pied" href="{{ route('activites.index') }}">Voir toute l'activité</a>
                        </div>
                    </div>
                    @endif
                    <div class="user-info">
                        <div>
                            <div class="user-name">{{ auth()->user()->name }}</div>
                            <div class="user-role">{{ auth()->user()->getRoleNames()->first() ?? 'N/A' }}</div>
                        </div>
                        <div class="user-avatar">{{ strtoupper(substr(auth()->user()->name, 0, 2)) }}</div>
                    </div>
                    <form method="POST" action="{{ route('logout') }}" style="margin:0;">
                        @csrf
                        <button type="submit" class="btn-icon-sm btn-icon-danger" title="Déconnexion"
                            style="cursor:pointer">
                            <i data-lucide="log-out" style="width:16px;height:16px"></i>
                        </button>
                    </form>
                </div>
            </header>

            {{-- Content --}}
            <main class="app-content">
                {{-- Flash Messages --}}
                @if(session('success'))
                    <div class="flash-success" id="flash-success">
                        <i data-lucide="check-circle" style="width:20px;height:20px"></i>
                        {{ session('success') }}
                        <button class="flash-close" onclick="this.parentElement.remove()">×</button>
                    </div>
                @endif
                @if(session('error'))
                    <div class="flash-error" id="flash-error">
                        <i data-lucide="alert-circle" style="width:20px;height:20px"></i>
                        {{ session('error') }}
                        <button class="flash-close" onclick="this.parentElement.remove()">×</button>
                    </div>
                @endif

                @yield('content')
            </main>
        </div>
    </div>

    <script>
        // Init icons
        lucide.createIcons();

        // Sidebar toggle for mobile
        function toggleSidebar() {
            document.getElementById('sidebar').classList.toggle('open');
            document.getElementById('sidebar-overlay').classList.toggle('show');
        }

        // Auto-dismiss flash messages
        setTimeout(() => {
            document.querySelectorAll('.flash-success, .flash-error').forEach(el => {
                el.style.opacity = '0'; el.style.transition = 'opacity 0.5s';
                setTimeout(() => el.remove(), 500);
            });
        }, 6000);
    </script>

    {{-- Boîtes de dialogue et notifications (à la place de alert/confirm du navigateur) --}}
    @include('partials.dialogue')

    @if($estAdmin)
    <script>
        // Cloche « Activité terrain » : ouverture, « tout lu », et vérification des nouveaux envois chaque minute
        (function () {
            var cloche = document.getElementById('cloche');
            if (!cloche) return;
            var bouton = document.getElementById('cloche-bouton');
            var panneau = document.getElementById('cloche-panneau');
            var badge = document.getElementById('cloche-badge');
            var badgeMenu = document.getElementById('menu-activites-badge');
            var liste = document.getElementById('cloche-liste');
            var dernierId = Number(cloche.dataset.dernier || 0);
            var titre = document.title;
            var csrf = document.querySelector('meta[name="csrf-token"]').content;

            function afficherCompte(n) {
                var texte = n > 99 ? '99+' : String(n);
                [badge, badgeMenu].forEach(function (b) {
                    if (!b) return;
                    b.hidden = n <= 0;
                    b.textContent = texte;
                });
                document.title = n > 0 ? '(' + texte + ') ' + titre : titre;
            }
            afficherCompte(Number(badge.hidden ? 0 : (badge.textContent === '99+' ? 100 : badge.textContent)));

            function ouvrir(oui) {
                panneau.hidden = !oui;
                bouton.setAttribute('aria-expanded', oui ? 'true' : 'false');
            }
            bouton.addEventListener('click', function (e) { e.stopPropagation(); ouvrir(panneau.hidden); });
            document.addEventListener('click', function (e) { if (!cloche.contains(e.target)) ouvrir(false); });
            document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panneau.hidden) { ouvrir(false); bouton.focus(); } });

            document.getElementById('cloche-tout-lu').addEventListener('click', function () {
                fetch(cloche.dataset.urlVues, {
                    method: 'POST', credentials: 'same-origin',
                    headers: { 'X-CSRF-TOKEN': csrf, 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
                }).then(function (r) {
                    if (!r.ok) return;
                    afficherCompte(0);
                    liste.querySelectorAll('.act-nouveau').forEach(function (el) { el.classList.remove('act-nouveau'); });
                    liste.querySelectorAll('.act-point').forEach(function (el) { el.remove(); });
                }).catch(function () {});
            });

            function verifier() {
                if (document.hidden) return;
                fetch(cloche.dataset.url + '?depuis=' + dernierId, {
                    credentials: 'same-origin',
                    headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
                }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
                    if (!d || !d.disponible) return;
                    afficherCompte(d.non_vues);
                    if (d.dernier_id > dernierId) {
                        dernierId = d.dernier_id;
                        liste.innerHTML = d.html;
                        if (window.lucide) lucide.createIcons();
                        (d.nouvelles || []).slice(0, 3).forEach(function (n) {
                            if (window.ofcaNotifier) ofcaNotifier('Nouveau : ' + n.texte, 'info');
                        });
                        if ((d.nouvelles || []).length) {
                            badge.classList.remove('cloche-pulse');
                            void badge.offsetWidth;
                            badge.classList.add('cloche-pulse');
                        }
                    }
                }).catch(function () {});
            }
            setInterval(verifier, 60000);
            document.addEventListener('visibilitychange', function () { if (!document.hidden) verifier(); });
        })();
    </script>
    @endif

    @stack('scripts')
</body>

</html>