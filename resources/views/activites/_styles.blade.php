{{-- Styles de la cloche et du journal « Activité terrain » (en ligne : pas de recompilation des assets) --}}
<style>
    .cloche { position: relative; }
    .cloche-bouton { position: relative; width: 40px; height: 40px; border-radius: 12px; border: 1px solid var(--color-border); background: #fff; color: var(--color-text-primary); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: background .15s, border-color .15s; }
    .cloche-bouton:hover, .cloche-bouton[aria-expanded="true"] { background: var(--color-primary-light); border-color: #BFE3CF; color: var(--color-primary); }
    .cloche-bouton:focus-visible { outline: 3px solid rgba(27, 107, 74, .35); outline-offset: 2px; }
    .cloche-badge { position: absolute; top: -6px; right: -6px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 999px; background: #DC2626; color: #fff; font-size: 11px; font-weight: 800; line-height: 20px; text-align: center; border: 2px solid #fff; box-sizing: content-box; }
    .cloche-badge.cloche-pulse { animation: cloche-pulse 1.2s ease-out 3; }
    @keyframes cloche-pulse { 0% { box-shadow: 0 0 0 0 rgba(220, 38, 38, .55); } 100% { box-shadow: 0 0 0 10px rgba(220, 38, 38, 0); } }
    .cloche-panneau { position: absolute; top: calc(100% + 10px); right: 0; width: min(400px, calc(100vw - 24px)); background: #fff; border: 1px solid var(--color-border); border-radius: 16px; box-shadow: 0 20px 45px rgba(17, 24, 39, .18); z-index: 900; overflow: hidden; }
    .cloche-entete { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--color-border); }
    .cloche-entete strong { font-size: 15px; }
    .cloche-tout-lu { border: none; background: none; color: var(--color-primary); font-weight: 600; font-size: 12px; cursor: pointer; font-family: inherit; padding: 4px 6px; border-radius: 6px; }
    .cloche-tout-lu:hover { background: var(--color-primary-light); }
    .cloche-liste { max-height: 420px; overflow-y: auto; padding: 6px; }
    .cloche-pied { display: block; text-align: center; padding: 12px; border-top: 1px solid var(--color-border); color: var(--color-primary); font-weight: 700; font-size: 13px; text-decoration: none; }
    .cloche-pied:hover { background: #F9FAFB; }

    .act-item { display: flex; align-items: flex-start; gap: 12px; padding: 12px 14px; border-radius: 12px; color: var(--color-text-primary); text-decoration: none; position: relative; transition: background .12s; }
    a.act-item:hover { background: #F9FAFB; }
    .act-compact { padding: 10px; }
    .act-nouveau { background: #F0FDF4; }
    a.act-nouveau:hover { background: #E7F8EE; }
    .act-icone { width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .act-texte { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
    .act-phrase { font-size: 13.5px; line-height: 1.45; color: #374151; overflow-wrap: anywhere; }
    .act-phrase strong { color: var(--color-text-primary); font-weight: 700; }
    .act-objet { font-weight: 600 !important; }
    .act-meta { font-size: 12px; color: var(--color-text-muted); }
    .act-alerte { color: #B45309; font-weight: 700; }
    .act-ok { color: #15803D; font-weight: 700; }
    .act-point { width: 9px; height: 9px; border-radius: 50%; background: #16A34A; flex-shrink: 0; margin-top: 6px; }
    .act-fleche { color: var(--color-text-muted); flex-shrink: 0; margin-top: 8px; }
    .act-vide { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 28px 16px; color: var(--color-text-muted); font-size: 13px; text-align: center; }
</style>
