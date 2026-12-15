{{--
    Boîtes de dialogue et notifications de l'administration (remplacent alert/confirm/prompt du navigateur).

    Utilisation dans les vues :
      <form ... data-confirm="Message" data-confirm-titre="Titre ?" data-confirm-bouton="Supprimer" data-confirm-ton="suppression">
      (ou les mêmes attributs sur un bouton submit précis)
    En JavaScript :
      await ofcaConfirmer('Message', { titre, bouton, ton })  → true / false
      await ofcaAlerte('Message', { titre, ton })              → (fermée)
      await ofcaSaisir('Message', { titre, libelle, type, bouton }) → texte ou null
      ofcaNotifier('Contour enregistré.', 'succes' | 'danger' | 'info')
    Tons : suppression, danger, attention, succes, info.
--}}
<style>
    .ofca-dialogue { border: none; border-radius: 16px; padding: 0; width: min(440px, calc(100vw - 32px)); box-shadow: 0 24px 60px rgba(17, 24, 39, .28); font-family: var(--font-base, system-ui, sans-serif); color: var(--color-text-primary, #111827); }
    .ofca-dialogue::backdrop { background: rgba(17, 24, 39, .55); backdrop-filter: blur(2px); }
    .ofca-dialogue[open] { animation: ofca-apparition .16s ease-out; }
    @keyframes ofca-apparition { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
    .ofca-dialogue-boite { padding: 26px 24px 22px; text-align: center; }
    .ofca-dialogue-icone { width: 54px; height: 54px; border-radius: 50%; margin: 0 auto 14px; display: flex; align-items: center; justify-content: center; }
    .ofca-dialogue-titre { margin: 0; font-size: 18px; font-weight: 800; line-height: 1.3; }
    .ofca-dialogue-message { margin: 8px 0 0; font-size: 14px; line-height: 1.55; color: var(--color-text-secondary, #4B5563); white-space: pre-line; }
    .ofca-dialogue-champ { margin-top: 18px; text-align: left; }
    .ofca-dialogue-champ label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    .ofca-dialogue-champ input { width: 100%; box-sizing: border-box; height: 44px; padding: 0 12px; border: 1.5px solid var(--color-border-strong, #D1D5DB); border-radius: 10px; font-size: 15px; font-family: inherit; }
    .ofca-dialogue-champ input:focus { outline: none; border-color: var(--color-primary, #1B6B4A); box-shadow: 0 0 0 3px rgba(27, 107, 74, .15); }
    .ofca-dialogue-actions { display: flex; gap: 10px; margin-top: 22px; }
    .ofca-dialogue-actions .ofca-btn { flex: 1; }
    .ofca-btn { height: 44px; padding: 0 16px; border-radius: 10px; font-weight: 700; font-size: 14px; cursor: pointer; border: 1.5px solid transparent; font-family: inherit; transition: filter .15s; }
    .ofca-btn:hover { filter: brightness(.95); }
    .ofca-btn:focus-visible { outline: 3px solid rgba(27, 107, 74, .35); outline-offset: 2px; }
    .ofca-btn-secondaire { background: #fff; border-color: var(--color-border-strong, #D1D5DB); color: #374151; }
    .ofca-btn-principal { background: var(--color-primary, #1B6B4A); color: #fff; }
    .ofca-btn-danger { background: #DC2626; color: #fff; }

    .ofca-notifications { position: fixed; top: 18px; right: 18px; z-index: 10000; display: flex; flex-direction: column; gap: 10px; max-width: min(380px, calc(100vw - 36px)); }
    .ofca-notification { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 12px; background: #fff; border: 1px solid var(--color-border, #E5E7EB); box-shadow: 0 10px 25px rgba(17, 24, 39, .15); font-size: 14px; font-family: var(--font-base, system-ui, sans-serif); animation: ofca-apparition .18s ease-out; }
    .ofca-notification-icone { width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .ofca-notification-texte { flex: 1; padding-top: 3px; color: #111827; }
    .ofca-notification button { border: none; background: none; cursor: pointer; color: #6B7280; font-size: 18px; line-height: 1; padding: 2px 4px; }
</style>

<dialog id="ofca-dialogue" class="ofca-dialogue" aria-labelledby="ofca-dialogue-titre" aria-describedby="ofca-dialogue-message">
    <div class="ofca-dialogue-boite">
        <div class="ofca-dialogue-icone" aria-hidden="true"></div>
        <h2 id="ofca-dialogue-titre" class="ofca-dialogue-titre"></h2>
        <p id="ofca-dialogue-message" class="ofca-dialogue-message"></p>
        <div class="ofca-dialogue-champ" hidden>
            <label for="ofca-dialogue-saisie"></label>
            <input id="ofca-dialogue-saisie" autocomplete="off">
        </div>
        <div class="ofca-dialogue-actions">
            <button type="button" class="ofca-btn ofca-btn-secondaire" data-role="annuler">Annuler</button>
            <button type="button" class="ofca-btn ofca-btn-principal" data-role="ok">Confirmer</button>
        </div>
    </div>
</dialog>
<div id="ofca-notifications" class="ofca-notifications" aria-live="polite"></div>

<script>
(function () {
    var boite = document.getElementById('ofca-dialogue');
    if (!boite || window.ofcaConfirmer) return;

    var icone = boite.querySelector('.ofca-dialogue-icone');
    var titre = boite.querySelector('.ofca-dialogue-titre');
    var message = boite.querySelector('.ofca-dialogue-message');
    var champ = boite.querySelector('.ofca-dialogue-champ');
    var libelle = champ.querySelector('label');
    var saisie = champ.querySelector('input');
    var btnAnnuler = boite.querySelector('[data-role="annuler"]');
    var btnOk = boite.querySelector('[data-role="ok"]');

    var TONS = {
        suppression: ['#FEE2E2', '#DC2626', '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>'],
        danger: ['#FEE2E2', '#DC2626', '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'],
        attention: ['#FEF3C7', '#D97706', '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'],
        succes: ['#DCFCE7', '#16A34A', '<path d="M20 6 9 17l-5-5"/>'],
        info: ['#DBEAFE', '#2563EB', '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>']
    };
    function svg(chemins, taille) {
        return '<svg width="' + taille + '" height="' + taille + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + chemins + '</svg>';
    }

    var resoudre = null;
    var mode = 'confirmer';
    var valeurAnnulation = function () { return mode === 'saisir' ? null : mode === 'alerte' ? true : false; };

    function ouvrir(o) {
        return new Promise(function (resolve) {
            if (resoudre) fermer(valeurAnnulation());
            resoudre = resolve;
            mode = o.mode;
            var ton = TONS[o.ton] ? o.ton : (mode === 'alerte' ? 'info' : 'danger');
            var t = TONS[ton];
            var risque = ton === 'suppression' || ton === 'danger';

            icone.style.background = t[0];
            icone.style.color = t[1];
            icone.innerHTML = svg(t[2], 26);
            titre.textContent = o.titre || (mode === 'alerte' ? 'Information' : 'Confirmer');
            message.textContent = o.message || '';
            message.hidden = !o.message;

            champ.hidden = mode !== 'saisir';
            if (mode === 'saisir') {
                libelle.textContent = o.libelle || '';
                saisie.type = o.type || 'text';
                saisie.placeholder = o.placeholder || '';
                saisie.value = o.valeur || '';
            }
            btnAnnuler.hidden = mode === 'alerte';
            btnAnnuler.textContent = o.annuler || 'Annuler';
            btnOk.textContent = o.bouton || (mode === 'alerte' ? 'OK' : 'Confirmer');
            btnOk.className = 'ofca-btn ' + (risque ? 'ofca-btn-danger' : 'ofca-btn-principal');

            boite.showModal();
            // Action risquée : le curseur va sur « Annuler » par sécurité
            (mode === 'saisir' ? saisie : (risque && mode !== 'alerte' ? btnAnnuler : btnOk)).focus();
        });
    }

    function fermer(valeur) {
        var r = resoudre;
        resoudre = null;
        if (boite.open) boite.close();
        if (r) r(valeur);
    }

    btnOk.addEventListener('click', function () {
        if (mode === 'saisir') {
            if (!saisie.value.trim()) { saisie.focus(); return; }
            fermer(saisie.value.trim());
        } else {
            fermer(true);
        }
    });
    btnAnnuler.addEventListener('click', function () { fermer(valeurAnnulation()); });
    boite.addEventListener('cancel', function (e) { e.preventDefault(); fermer(valeurAnnulation()); }); // touche Échap
    boite.addEventListener('click', function (e) { if (e.target === boite) fermer(valeurAnnulation()); }); // clic sur le fond
    saisie.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); btnOk.click(); } });

    window.ofcaConfirmer = function (msg, o) { o = o || {}; o.message = msg; o.mode = 'confirmer'; return ouvrir(o); };
    window.ofcaAlerte = function (msg, o) { o = o || {}; o.message = msg; o.mode = 'alerte'; return ouvrir(o); };
    window.ofcaSaisir = function (msg, o) { o = o || {}; o.message = msg; o.mode = 'saisir'; return ouvrir(o); };

    window.ofcaNotifier = function (msg, ton) {
        var t = TONS[ton] || TONS.succes;
        var zone = document.getElementById('ofca-notifications');
        var n = document.createElement('div');
        n.className = 'ofca-notification';
        n.setAttribute('role', ton === 'danger' ? 'alert' : 'status');
        var ic = document.createElement('span');
        ic.className = 'ofca-notification-icone';
        ic.style.background = t[0];
        ic.style.color = t[1];
        ic.innerHTML = svg(t[2], 15);
        var texte = document.createElement('span');
        texte.className = 'ofca-notification-texte';
        texte.textContent = msg;
        var croix = document.createElement('button');
        croix.type = 'button';
        croix.setAttribute('aria-label', 'Fermer');
        croix.textContent = '×';
        croix.onclick = function () { n.remove(); };
        n.append(ic, texte, croix);
        zone.appendChild(n);
        setTimeout(function () { n.remove(); }, 6000);
    };

    // Formulaires (ou boutons) portant data-confirm : confirmation avant l'envoi.
    // Écoute en phase de remontée : les validations propres à une page passent avant.
    document.addEventListener('submit', function (e) {
        var form = e.target;
        if (e.defaultPrevented || !(form instanceof HTMLFormElement)) return;
        var bouton = e.submitter;
        var source = bouton && bouton.dataset && bouton.dataset.confirm !== undefined ? bouton : form;
        if (source.dataset.confirm === undefined) return;
        if (form.dataset.confirme === '1') { delete form.dataset.confirme; return; }
        e.preventDefault();
        window.ofcaConfirmer(source.dataset.confirm, {
            titre: source.dataset.confirmTitre,
            bouton: source.dataset.confirmBouton,
            ton: source.dataset.confirmTon || 'danger'
        }).then(function (ok) {
            if (!ok) return;
            form.dataset.confirme = '1';
            if (form.requestSubmit) { bouton ? form.requestSubmit(bouton) : form.requestSubmit(); } else { form.submit(); }
        });
    });
})();
</script>
