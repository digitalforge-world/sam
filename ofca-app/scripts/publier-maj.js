// Publie une mise à jour OTA (sans nouvel APK) sur le canal « preview ».
//
//   npm run maj -- "Message de la mise à jour"
//
// 1. compile le bundle Android avec le .env local et un cache vidé ;
// 2. vérifie que le jeton Mapbox est bien dans le bundle (sinon : arrêt, rien n'est publié) ;
// 3. publie exactement ce bundle vérifié.
//
// Pourquoi : `eas update --environment ...` ignore le .env local, et le cache de Metro
// peut resservir un ancien bundle compilé sans jeton → la carte des parcelles disparaît.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const racine = path.join(__dirname, '..');
const dossierBundle = path.join(racine, 'dist', '_expo', 'static', 'js', 'android');

function arreter(message) {
    console.error(`\n✖ ${message}\nRien n'a été publié.\n`);
    process.exit(1);
}

function lancer(commande) {
    console.log(`\n› ${commande}\n`);
    execSync(commande, { cwd: racine, stdio: 'inherit' });
}

const message = (process.argv.slice(2).join(' ').trim() || 'Mise à jour').replace(/"/g, "'");

// 1. Jeton présent dans le .env local ?
const env = fs.existsSync(path.join(racine, '.env')) ? fs.readFileSync(path.join(racine, '.env'), 'utf8') : '';
const jeton = (env.match(/^EXPO_PUBLIC_MAPBOX_TOKEN=(.*)$/m)?.[1] ?? '').replace(/["'\s]/g, '');
if (!jeton) arreter('EXPO_PUBLIC_MAPBOX_TOKEN est absent du fichier .env.');

// 2. Compilation propre (même commande que celle d'eas update)
try {
    lancer('npx expo export --output-dir dist --dump-sourcemap --dump-assetmap --platform android --clear');
} catch {
    arreter('La compilation a échoué.');
}

// 3. Le jeton est-il dans le bundle compilé ?
const bundles = fs.readdirSync(dossierBundle).filter((f) => f.endsWith('.hbc') || f.endsWith('.js'));
const avecJeton = bundles.some((f) => fs.readFileSync(path.join(dossierBundle, f)).includes(jeton));
if (!avecJeton) arreter('Le jeton Mapbox est absent du bundle compilé : la carte ne s\'afficherait pas.');
console.log('\n✔ Jeton Mapbox présent dans le bundle.');

// 4. Publication du bundle vérifié, sans le recompiler
try {
    lancer(`eas update --channel preview --platform android --skip-bundler --environment preview --message "${message}"`);
} catch {
    arreter('La publication a échoué (souvent un délai dépassé chez Expo) : relancez la commande.');
}
