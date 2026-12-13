import { useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';

// ─────────────────────────────────────────────────────────────
// Mises à jour OTA (eas update) appliquées en moins d'une minute.
//
// Vérifie au démarrage, au retour dans l'appli et toutes les 60 s.
// Une mise à jour téléchargée n'est appliquée (redémarrage du JS) que sur un
// écran sans saisie en cours — accueil ou connexion — pour ne jamais faire
// perdre un formulaire ou un levé GPS. Sur un autre écran, elle est appliquée
// dès le retour à l'accueil.
// ─────────────────────────────────────────────────────────────

const CHECK_INTERVAL_MS = 60 * 1000;
const SAFE_ROUTES = ['Dashboard', 'Login'];
const LAST_RELOAD_KEY = 'ota_last_reload_update_id';

export function useOtaUpdates(navigationRef) {
    const pendingIdRef = useRef(null); // id de la mise à jour téléchargée, en attente d'application
    const busyRef = useRef(false);

    const isSafeScreen = useCallback(() => {
        const route = navigationRef.getCurrentRoute?.();
        return !route || SAFE_ROUTES.includes(route.name);
    }, [navigationRef]);

    const applyIfSafe = useCallback(async () => {
        const id = pendingIdRef.current;
        if (!id || !isSafeScreen()) return;
        pendingIdRef.current = null;
        try {
            // Garde-fou anti-boucle : on ne redémarre qu'une fois par mise à jour
            await AsyncStorage.setItem(LAST_RELOAD_KEY, id);
            await Updates.reloadAsync();
        } catch {
            /* le redémarrage a échoué : la mise à jour s'appliquera au prochain lancement */
        }
    }, [isSafeScreen]);

    const check = useCallback(async () => {
        if (busyRef.current) return;
        if (pendingIdRef.current) { await applyIfSafe(); return; }
        busyRef.current = true;
        try {
            const result = await Updates.checkForUpdateAsync();
            if (result.isAvailable || result.isRollBackToEmbedded) {
                const fetched = await Updates.fetchUpdateAsync();
                const id = fetched.manifest?.id ?? result.manifest?.id ?? 'rollback';
                const dejaTente = await AsyncStorage.getItem(LAST_RELOAD_KEY);
                if (id !== Updates.updateId && id !== dejaTente) pendingIdRef.current = id;
            }
        } catch {
            /* hors ligne ou serveur indisponible : nouvel essai au prochain passage */
        } finally {
            busyRef.current = false;
        }
        await applyIfSafe();
    }, [applyIfSafe]);

    useEffect(() => {
        if (__DEV__ || !Updates.isEnabled) return undefined;
        check();
        const timer = setInterval(check, CHECK_INTERVAL_MS);
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') check();
        });
        return () => {
            clearInterval(timer);
            sub.remove();
        };
    }, [check]);

    // À brancher sur NavigationContainer.onStateChange : applique la mise à jour
    // en attente dès que l'utilisateur revient sur un écran sûr.
    return applyIfSafe;
}
