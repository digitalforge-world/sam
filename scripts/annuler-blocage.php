<?php
// Annule le blocage ajouté par erreur par maj-serveur.sh (étape 3) dans les
// dossiers des AUTRES sites. Le dossier /htdocs/ofca/ofca (copie publique d'OFCA)
// reste bloqué volontairement.
//  - un ancien .htaccess existait : il est remis tel quel (.htaccess.avant-blocage) ;
//  - sinon : le .htaccess ajouté est supprimé, seulement s'il est exactement le nôtre.
$notre = "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n"
       . "<IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n</IfModule>\n";
$racine = getenv('RACINE_TEST') ?: '';
$dossiers = [
    '/htdocs/Agrooshop-app',
    '/htdocs/agroshoptg.digitalforges.org',
    '/htdocs/agroshoptg.store',
    '/htdocs/anggelos-app',
    '/htdocs/auto-import',
    '/htdocs/biofarmtrading',
    '/htdocs/cabaacabaa',
    '/htdocs/sewoda-bernard.digitalforges.org',
    '/htdocs/tgevent-app',
    '/htdocs/zgp',
    '/htdocs/anggelos-app/Anggelos-app',
    '/htdocs/noxeeclat-app/noxeeclat-app',
    '/htdocs/noxeeclat-app/noxeeclat.store',
];
$echecs = 0;
foreach ($dossiers as $d) {
    $d = $racine . $d;
    $ht = "$d/.htaccess";
    $avant = "$ht.avant-blocage";
    if (is_file($avant)) {
        if (rename($avant, $ht)) {
            echo "RÉTABLI   (ancien .htaccess remis)      $d\n";
        } else {
            echo "ÉCHEC     $d\n"; $echecs++;
        }
    } elseif (is_file($ht) && file_get_contents($ht) === $notre) {
        if (unlink($ht)) {
            echo "RÉTABLI   (blocage retiré)              $d\n";
        } else {
            echo "ÉCHEC     $d\n"; $echecs++;
        }
    } else {
        echo "inchangé  (pas de blocage de notre part) $d\n";
    }
}
echo $echecs ? "== $echecs échec(s) : envoyez ce résultat à Claude.\n" : "== Terminé : les 13 sites sont rétablis. Envoyez ce résultat à Claude.\n";
