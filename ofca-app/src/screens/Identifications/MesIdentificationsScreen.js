import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
    View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient, { getQueue } from '../../api/client';
import { COLORS, SHADOWS } from '../../theme';

// ─────────────────────────────────────────────────────────────
// Suivi des identifications envoyées par le contrôleur :
// statut de validation, motif de rejet, et accès à la correction.
// ─────────────────────────────────────────────────────────────

const STATUTS = {
    REJETE: { label: 'À corriger', badge: 'Rejetée', color: '#DC2626', surface: '#FEF2F2', icon: 'alert-circle' },
    EN_ATTENTE: { label: 'En attente', badge: 'En attente', color: '#B45309', surface: '#FFFBEB', icon: 'clock-outline' },
    APPROUVE: { label: 'Approuvées', badge: 'Approuvée', color: '#15803D', surface: '#F0FDF4', icon: 'check-decagram' },
};

const FILTRES = [
    { key: 'REJETE' },
    { key: 'EN_ATTENTE' },
    { key: 'APPROUVE' },
    { key: '', label: 'Toutes' },
];

const APPROBATIONS = { BIO: 'BIO', OK: 'Conforme', DECLASSIFIED: 'Déclassée' };

const formatDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('fr-FR');
};

export default function MesIdentificationsScreen({ navigation, route }) {
    const [filtre, setFiltre] = useState(route?.params?.statut ?? '');
    const [items, setItems] = useState([]);
    const [counts, setCounts] = useState({ REJETE: 0, EN_ATTENTE: 0, APPROUVE: 0 });
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [fromCache, setFromCache] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [enFile, setEnFile] = useState(0);
    const requestIdRef = useRef(0);

    // Ouverture depuis l'alerte du tableau de bord (ex. { statut: 'REJETE' })
    useEffect(() => {
        if (route?.params?.statut !== undefined) changerFiltre(route.params.statut);
    }, [route?.params?.statut]); // eslint-disable-line react-hooks/exhaustive-deps

    const charger = useCallback(async (statut, numeroPage = 1) => {
        const requestId = ++requestIdRef.current; // ignore les réponses d'un ancien filtre
        try {
            const res = await apiClient.get('/identifications', {
                params: { statut: statut || undefined, page: numeroPage, per_page: 20 },
            });
            if (requestId !== requestIdRef.current) return;
            const body = res.data ?? {};
            setItems((prev) => (numeroPage === 1 ? body.data ?? [] : [...prev, ...(body.data ?? [])]));
            setCounts(body.counts ?? { REJETE: 0, EN_ATTENTE: 0, APPROUVE: 0 });
            setPage(body.current_page ?? numeroPage);
            setLastPage(body.last_page ?? numeroPage);
            setFromCache(!!res.fromCache);
            setErreur(null);
        } catch (e) {
            if (requestId !== requestIdRef.current) return;
            if (numeroPage === 1) setItems([]);
            setErreur('Impossible de charger vos identifications. Vérifiez votre connexion puis tirez vers le bas pour réessayer.');
        } finally {
            if (requestId === requestIdRef.current) {
                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
            }
        }
    }, []);

    const compterFile = useCallback(async () => {
        const queue = await getQueue();
        setEnFile(queue.filter((q) => String(q.url || '').startsWith('/identifications')).length);
    }, []);

    // Rechargement à chaque retour sur l'écran (ex. après une correction)
    useFocusEffect(useCallback(() => {
        charger(filtre, 1);
        compterFile();
    }, [filtre, charger, compterFile]));

    const changerFiltre = (key) => {
        if (key === filtre) return;
        setLoading(true);
        setItems([]);
        setFiltre(key);
    };

    const rafraichir = () => {
        setRefreshing(true);
        charger(filtre, 1);
        compterFile();
    };

    const chargerSuite = () => {
        if (loadingMore || loading || page >= lastPage) return;
        setLoadingMore(true);
        charger(filtre, page + 1);
    };

    const total = counts.REJETE + counts.EN_ATTENTE + counts.APPROUVE;

    const renderItem = ({ item }) => {
        const s = STATUTS[item.statut] ?? STATUTS.EN_ATTENTE;
        const corrigee = item.statut === 'EN_ATTENTE' && (item.soumissions ?? 1) > 1;
        const producteur = item.producteur ? `${item.producteur.nom ?? ''} ${item.producteur.prenom ?? ''}`.trim() : '—';
        const superficie = item.superficie != null ? `${Number(item.superficie).toFixed(4)} ha` : '—';

        return (
            <TouchableOpacity
                style={[styles.card, item.statut === 'REJETE' && styles.cardRejet]}
                activeOpacity={0.75}
                onPress={() => navigation.navigate('IdentificationDetail', { id: item.id })}
            >
                <View style={styles.cardTop}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{item.nom_parcelle || item.numero}</Text>
                    <View style={[styles.badge, { backgroundColor: s.surface }]}>
                        <MaterialCommunityIcons name={s.icon} size={13} color={s.color} />
                        <Text style={[styles.badgeText, { color: s.color }]}>{s.badge}</Text>
                    </View>
                </View>

                <Text style={styles.meta}>{producteur} · {superficie}</Text>
                <Text style={styles.metaLight}>
                    {item.numero} · envoyée le {formatDate(item.resoumis_le ?? item.created_at)}
                </Text>

                {item.statut === 'REJETE' && (
                    <View style={styles.motifBox}>
                        <Text style={styles.motifTitle}>Motif du rejet ({formatDate(item.valide_le)})</Text>
                        <Text style={styles.motifText}>{item.motif_rejet || 'Aucun motif précisé.'}</Text>
                        <TouchableOpacity
                            style={styles.corrigerBtn}
                            onPress={() => navigation.navigate('Identifications', { identificationId: item.id })}
                        >
                            <MaterialCommunityIcons name="pencil-outline" size={18} color="#fff" />
                            <Text style={styles.corrigerText}>Corriger et renvoyer</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {corrigee && (
                    <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="undo-variant" size={14} color="#1D4ED8" />
                        <Text style={styles.infoText}>Corrigée et renvoyée ({item.soumissions}e envoi), en attente de validation</Text>
                    </View>
                )}

                {item.statut === 'APPROUVE' && (
                    <View style={styles.infoRow}>
                        <MaterialCommunityIcons name="check" size={14} color="#15803D" />
                        <Text style={[styles.infoText, { color: '#15803D' }]}>
                            Validée le {formatDate(item.valide_le)}{item.approbation ? ` · ${APPROBATIONS[item.approbation] ?? item.approbation}` : ''}
                        </Text>
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <View style={styles.container}>
            {/* Filtres */}
            <View style={styles.filtres}>
                {FILTRES.map((f) => {
                    const s = STATUTS[f.key];
                    const actif = filtre === f.key;
                    const n = f.key ? counts[f.key] : total;
                    const couleur = s?.color ?? COLORS.validation;
                    return (
                        <TouchableOpacity
                            key={f.key || 'all'}
                            onPress={() => changerFiltre(f.key)}
                            style={[styles.chip, actif && { backgroundColor: couleur, borderColor: couleur }]}
                        >
                            <Text style={[styles.chipText, actif && { color: '#fff' }]}>{f.label ?? s.label}</Text>
                            <View style={[styles.chipCount, actif
                                ? { backgroundColor: 'rgba(255,255,255,0.3)' }
                                : f.key === 'REJETE' && n > 0 && { backgroundColor: '#DC2626' }]}
                            >
                                <Text style={[styles.chipCountText, (actif || (f.key === 'REJETE' && n > 0)) && { color: '#fff' }]}>{n}</Text>
                            </View>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {fromCache && (
                <View style={styles.offline}>
                    <MaterialCommunityIcons name="cloud-off-outline" size={16} color="#92400E" />
                    <Text style={styles.offlineText}>Hors ligne : dernière liste enregistrée sur le téléphone.</Text>
                </View>
            )}

            {enFile > 0 && (
                <TouchableOpacity style={styles.queueBox} onPress={() => navigation.navigate('Sync')}>
                    <MaterialCommunityIcons name="cloud-upload-outline" size={18} color="#1D4ED8" />
                    <Text style={styles.queueText}>
                        {enFile} envoi{enFile > 1 ? 's' : ''} pas encore synchronisé{enFile > 1 ? 's' : ''} : il{enFile > 1 ? 's' : ''} n'apparaîtr{enFile > 1 ? 'ont' : 'a'} ici qu'après la synchronisation.
                    </Text>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#1D4ED8" />
                </TouchableOpacity>
            )}

            {loading ? (
                <View style={styles.center}><ActivityIndicator size="large" color={COLORS.validation} /></View>
            ) : (
                <FlatList
                    data={items}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={rafraichir} colors={[COLORS.validation]} />}
                    onEndReached={chargerSuite}
                    onEndReachedThreshold={0.4}
                    ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={COLORS.validation} /> : null}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <MaterialCommunityIcons name={erreur ? 'cloud-off-outline' : 'inbox-outline'} size={48} color={COLORS.textDisabled} />
                            <Text style={styles.emptyText}>
                                {erreur ?? (filtre === 'REJETE'
                                    ? 'Aucune identification à corriger.'
                                    : 'Aucune identification dans cette catégorie.')}
                            </Text>
                        </View>
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    filtres: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: COLORS.border },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#fff' },
    chipText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
    chipCount: { minWidth: 20, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10, backgroundColor: '#F3F4F6', alignItems: 'center' },
    chipCountText: { fontSize: 11, fontWeight: '800', color: COLORS.textTertiary },

    offline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', paddingHorizontal: 16, paddingVertical: 8 },
    offlineText: { flex: 1, fontSize: 12, color: '#92400E' },
    queueBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: 12 },
    queueText: { flex: 1, fontSize: 12, color: '#1D4ED8' },

    list: { padding: 16, paddingBottom: 40, flexGrow: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, ...SHADOWS.small },
    cardRejet: { borderWidth: 1, borderColor: '#FECACA' },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.textPrimary },
    badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    meta: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6 },
    metaLight: { fontSize: 11, color: COLORS.textTertiary, marginTop: 2 },

    motifBox: { marginTop: 12, backgroundColor: '#FEF2F2', borderRadius: 12, padding: 12 },
    motifTitle: { fontSize: 12, fontWeight: '800', color: '#991B1B' },
    motifText: { fontSize: 14, color: '#7F1D1D', marginTop: 4, lineHeight: 20 },
    corrigerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 11, marginTop: 12 },
    corrigerText: { color: '#fff', fontWeight: '800', fontSize: 14 },

    infoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
    infoText: { flex: 1, fontSize: 12, color: '#1D4ED8', fontWeight: '600' },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 12 },
    emptyText: { fontSize: 14, color: COLORS.textTertiary, textAlign: 'center', paddingHorizontal: 32 },
});
