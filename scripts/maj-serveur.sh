#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Mise à jour manuelle du serveur OFCA, en attendant que le déploiement
# automatique soit réparé. À lancer depuis le dossier du site :
#   cd ~/htdocs/ofca && curl -fsSL <url de ce script> | bash
#
# L'hébergement est un environnement restreint (pas de mktemp, dirname, cmp…) :
# ce script n'utilise que les commandes internes de bash, curl et php.
#
# 1. Remplace les fichiers modifiés (version du commit C), avec sauvegarde dans
#    storage/app/. Si Laravel ne démarre plus ensuite, les anciens fichiers sont remis.
# 2. Lance la migration et reconstruit les caches.
# 3. Bloque l'accès web à la copie publique laissée par le déploiement FTP
#    (aucune suppression : ajoute seulement un .htaccess qui refuse l'accès).
# ─────────────────────────────────────────────────────────────────────────────
set -u
C=7bda9d2dd883529bf8093aed58dd65e42004638a
RAW="https://raw.githubusercontent.com/digitalforge-world/sam/$C"
FICHIERS="
app/Http/Controllers/Api/ControleApiController.php
app/Http/Controllers/Api/IdentificationApiController.php
app/Http/Controllers/Api/LocationController.php
app/Http/Controllers/Api/OrganisationPaysanneApiController.php
app/Http/Controllers/Api/ProducteurApiController.php
app/Http/Controllers/Api/ProfileApiController.php
app/Models/Controle.php
app/Models/Identification.php
app/Models/Producteur.php
app/Models/User.php
app/Providers/AppServiceProvider.php
database/migrations/2026_12_13_000001_add_signature_to_users_and_answers_to_controles.php
routes/api.php
"

# Opérations sur les fichiers, en PHP (lu depuis l'entrée standard)
outil() {
php -- "$@" <<'PHP'
<?php
$cmd = $argv[1] ?? '';
$site = getcwd();

function dossier($d) { if ($d !== '' && !is_dir($d)) mkdir($d, 0755, true); }
function supprimer($d) {
    if (!is_dir($d)) return;
    foreach (scandir($d) as $e) {
        if ($e === '.' || $e === '..') continue;
        $p = "$d/$e";
        (is_dir($p) && !is_link($p)) ? supprimer($p) : unlink($p);
    }
    rmdir($d);
}

switch ($cmd) {
    case 'appliquer': // appliquer <dossier de préparation> <fichiers...>
        $stage = $argv[2];
        $backup = $site . '/storage/app/sauvegarde_maj_' . date('Ymd_His');
        $manifest = ['changes' => [], 'nouveaux' => []];
        foreach (array_slice($argv, 3) as $f) {
            $neuf = file_get_contents("$stage/$f");
            if ($neuf === false) { fwrite(STDERR, "lecture impossible : $f\n"); exit(1); }
            if (is_file($f) && file_get_contents($f) === $neuf) { echo "   déjà à jour  $f\n"; continue; }
            dossier(dirname($f));
            if (is_file($f)) {
                dossier(dirname("$backup/$f"));
                copy($f, "$backup/$f");
                $manifest['changes'][] = $f;
            } else {
                $manifest['nouveaux'][] = $f;
            }
            if (file_put_contents("$f.maj-tmp", $neuf) === false || !rename("$f.maj-tmp", $f)) {
                fwrite(STDERR, "écriture impossible : $f\n"); exit(1);
            }
            echo "   MIS À JOUR   $f\n";
        }
        if ($manifest['changes'] || $manifest['nouveaux']) {
            dossier($backup);
            file_put_contents("$backup/manifest.json", json_encode($manifest));
            file_put_contents("$stage/sauvegarde.txt", $backup);
            echo "   anciennes versions sauvegardées dans $backup\n";
        }
        break;

    case 'retablir': // retablir <dossier de sauvegarde>
        $backup = $argv[2];
        $m = json_decode((string) @file_get_contents("$backup/manifest.json"), true) ?: ['changes' => [], 'nouveaux' => []];
        foreach ($m['changes'] as $f) { copy("$backup/$f", $f); echo "   remis        $f\n"; }
        foreach ($m['nouveaux'] as $f) { @unlink($f); echo "   retiré       $f\n"; }
        break;

    case 'nettoyer': // nettoyer <dossier>
        supprimer($argv[2]);
        break;

    case 'proteger': // bloque l'accès web aux copies déposées par le déploiement FTP
        $depart = dirname(dirname($site));
        $file = [[$depart, 0]];
        $vus = 0;
        $trouve = false;
        $regles = "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n"
                . "<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n";
        while ($file && $vus < 20000) {
            [$d, $prof] = array_shift($file);
            $vus++;
            $entrees = @scandir($d);
            if ($entrees === false) continue;
            if (in_array('.ftp-deploy-sync-state.json', $entrees, true)) {
                $reel = realpath($d);
                $estSite = $reel === realpath($site);
                $estParent = str_starts_with(realpath($site) . '/', rtrim($reel, '/') . '/');
                if (!$estSite && !$estParent) {
                    $trouve = true;
                    echo "   copie trouvée : $reel\n";
                    $ht = "$reel/.htaccess";
                    if (is_file($ht) && str_contains(file_get_contents($ht), 'Require all denied')) {
                        echo "   accès web déjà bloqué\n";
                    } else {
                        if (is_file($ht)) copy($ht, "$ht.avant-blocage");
                        file_put_contents($ht, $regles);
                        echo "   accès web bloqué ($ht)\n";
                    }
                }
            }
            if ($prof >= 4) continue;
            foreach ($entrees as $e) {
                if ($e === '.' || $e === '..' || in_array($e, ['vendor', 'node_modules', 'storage', '.git', 'proc', 'sys', 'dev'], true)) continue;
                $p = rtrim($d, '/') . "/$e";
                if (is_dir($p) && !is_link($p)) $file[] = [$p, $prof + 1];
            }
        }
        if (!$trouve) echo "   aucune copie trouvée\n";
        break;
}
PHP
}

SITE="$(pwd -P)"
if [ ! -f artisan ]; then
    echo "ERREUR : lancez ce script depuis le dossier du site :  cd ~/htdocs/ofca"
    exit 1
fi
if ! php artisan --version >/dev/null 2>&1; then
    echo "ERREUR : Laravel ne démarre pas AVANT la mise à jour. Rien n'a été modifié."
    php artisan --version
    exit 1
fi

echo "== 1. Fichiers du site ($SITE)"
STAGE="$SITE/storage/app/maj-serveur-preparation"
outil nettoyer "$STAGE"
for f in $FICHIERS; do
    if ! curl -fsSL --create-dirs -o "$STAGE/$f" "$RAW/$f" || ! php -l "$STAGE/$f" >/dev/null 2>&1; then
        echo "ARRÊT : impossible de récupérer $f. Rien n'a été modifié."
        outil nettoyer "$STAGE"
        exit 1
    fi
done
if ! outil appliquer "$STAGE" $FICHIERS; then
    echo "ERREUR pendant la copie des fichiers : envoyez ce résultat à Claude."
    exit 1
fi
SAUVEGARDE=""
[ -f "$STAGE/sauvegarde.txt" ] && read -r SAUVEGARDE < "$STAGE/sauvegarde.txt"
outil nettoyer "$STAGE"

if ! php artisan --version >/dev/null 2>&1; then
    echo "ERREUR : Laravel ne démarre plus. Remise des anciens fichiers..."
    [ -n "$SAUVEGARDE" ] && outil retablir "$SAUVEGARDE"
    php artisan --version
    echo "Anciens fichiers remis. Envoyez ce résultat à Claude."
    exit 1
fi

echo "== 2. Base de données et caches"
php artisan migrate --force || { echo "ERREUR pendant la migration : envoyez ce résultat à Claude."; exit 1; }
php artisan config:cache
php artisan route:cache

echo "== 3. Copie publique laissée par le déploiement automatique"
echo "   étape désactivée : elle bloquait aussi les autres sites (voir annuler-blocage.php)"

echo "== Terminé. Envoyez tout ce résultat à Claude."
