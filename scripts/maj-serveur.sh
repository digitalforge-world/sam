#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Mise à jour manuelle du serveur OFCA, en attendant que le déploiement
# automatique soit réparé. À lancer depuis le dossier du site :
#   cd ~/htdocs/ofca && curl -fsSL <url de ce script> | bash
#
# 1. Remplace les fichiers modifiés (version du commit C), avec sauvegarde.
#    Si Laravel ne démarre plus ensuite, les anciens fichiers sont remis.
# 2. Lance la migration et reconstruit les caches.
# 3. Bloque l'accès web à la copie publique laissée par le déploiement FTP
#    (aucune suppression : ajoute seulement un .htaccess « Require all denied »).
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
B="$HOME/sauvegarde_ofca_$(date +%Y%m%d_%H%M%S)"
TMP="$(mktemp -d)"
for f in $FICHIERS; do
    mkdir -p "$TMP/$(dirname "$f")"
    if ! curl -fsSL "$RAW/$f" -o "$TMP/$f" || ! php -l "$TMP/$f" >/dev/null 2>&1; then
        echo "ARRÊT : impossible de récupérer $f. Rien n'a été modifié."
        rm -rf "$TMP"
        exit 1
    fi
done
CHANGES=""
NOUVEAUX=""
for f in $FICHIERS; do
    if [ -f "$f" ] && cmp -s "$f" "$TMP/$f"; then
        echo "   déjà à jour  $f"
        continue
    fi
    mkdir -p "$(dirname "$f")"
    if [ -f "$f" ]; then
        mkdir -p "$B/$(dirname "$f")" && cp -p "$f" "$B/$f"
        CHANGES="$CHANGES $f"
    else
        NOUVEAUX="$NOUVEAUX $f"
    fi
    cp "$TMP/$f" "$f"
    echo "   MIS À JOUR   $f"
done
rm -rf "$TMP"

if ! php artisan --version >/dev/null 2>&1; then
    echo "ERREUR : Laravel ne démarre plus. Remise des anciens fichiers..."
    for f in $CHANGES; do cp -p "$B/$f" "$f"; done
    for f in $NOUVEAUX; do rm -f "$f"; done
    php artisan --version
    echo "Anciens fichiers remis. Envoyez ce résultat à Claude."
    exit 1
fi
[ -n "$CHANGES" ] && echo "   anciennes versions sauvegardées dans $B"

echo "== 2. Base de données et caches"
php artisan migrate --force || { echo "ERREUR pendant la migration : envoyez ce résultat à Claude."; exit 1; }
php artisan config:cache
php artisan route:cache

echo "== 3. Copie publique laissée par le déploiement automatique"
TROUVE=0
while IFS= read -r s; do
    d="$(cd "$(dirname "$s")" && pwd -P)"
    [ "$d" = "$SITE" ] && continue
    TROUVE=1
    echo "   copie trouvée : $d"
    if [ -f "$d/.htaccess" ] && grep -q "Require all denied" "$d/.htaccess"; then
        echo "   accès web déjà bloqué"
    else
        [ -f "$d/.htaccess" ] && cp -p "$d/.htaccess" "$d/.htaccess.avant-blocage"
        printf 'Require all denied\n' > "$d/.htaccess"
        echo "   accès web bloqué ($d/.htaccess)"
    fi
done < <(find "$HOME" -maxdepth 4 -name .ftp-deploy-sync-state.json 2>/dev/null)
[ "$TROUVE" = 0 ] && echo "   aucune copie trouvée"

echo "== Terminé. Envoyez tout ce résultat à Claude."
