import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
    View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient, { getQueue } from '../../api/client';
import { COLORS } from '../../theme';
import {
    useEnTete, useMargeBas, BoutonAjout, Carte, Pastille, Filtres, BandeauCache, UI,
} from '../../components/ListeUI';

// ─────────────────────────────────────────────────────────────
// Liste des identifications du contrôleur : statut de validation,
// motif de rejet et accès direct à la correction.
// ─────────────────────────────────────────────────────────────

const STATUTS = {
    REJETE: { label: 'À corriger', badge: 'Rejetée', couleur: '#991B1B', fond: '#FEE2E2', bordure: '#FECACA' },
    EN_ATTENTE: { label: 'En attente', badge: 'En attente', couleur: '#92400E', fond: '#FEF3C7', bordure: '#FDE68A' },
    APPROUVE: { label: 'Approuvées', badge: 'Approuvée', couleur: '#166534', fond: '#DCFCE7', bordure: '#BBF7D0' },
};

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
    const margeBas = useMargeBas();

    const total = counts.REJETE + counts.EN_ATTENTE + counts.APPROUVE;
    useEnTete(navigation, 'Identifications', `${total} parcelle${total > 1 ? 's' : ''} identifiée${total > 1 ? 's' : ''}`);

    // Ouverture depuis l'accueil (ex. { statut: 'REJETE' })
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

    const options = [
        { key: '', label: 'Toutes', count: total },
        ...['REJETE', 'EN_ATTENTE', 'APPROUVE'].map((k) => ({
            key: k, label: STATUTS[k].label, count: counts[k],
            couleur: STATUTS[k].couleur, fond: STATUTS[k].fond, bordure: STATUTS[k].bordure,
        })),
    ];

    const renderItem = ({ item }) => {
        const s = STATUTS[item.statut] ?? STATUTS.EN_ATTENTE;
        const producteur = item.producteur ? `${item.producteur.nom ?? ''} ${item.producteur.prenom ?? ''}`.trim() : null;
        const superficie = item.superficie != null ? `${Number(item.superficie).toFixed(4).replace('.', ',')} ha` : null;
        const envois = item.soumissions ?? 1;

        let date;
        if (item.statut === 'REJETE') date = `Rejetée le ${formatDate(item.valide_le)}`;
        else if (item.statut === 'APPROUVE') {
            date = `Validée le ${formatDate(item.valide_le)}${item.approbation ? ` · ${APPROBATIONS[item.approbation] ?? item.approbation}` : ''}`;
        } else date = `Envoyée le ${formatDate(item.resoumis_le ?? item.created_at)}${envois > 1 ? ` · ${envois}e envoi` : ''}`;

        return (
            <Carte
                icone="map-outline"
                couleur={COLORS.identificationDark}
                surface={COLORS.identificationSurface}
                titre={item.nom_parcelle || item.numero}
                lignes={[[producteur, superficie].filter(Boolean).join(' · '), date]}
                badge={<Pastille label={s.badge} couleur={s.couleur} fond={s.fond} />}
                bordure={item.statut === 'REJETE' ? '#FECACA' : undefined}
                onPress={() => navigation.navigate('IdentificationDetail', { id: item.id })}
            >
                {item.statut === 'REJETE' && (
                    <>
                        <View style={styles.motifBoite}>
                            <Text style={styles.motif}>
                                <Text style={{ fontWeight: '700' }}>Motif : </Text>
                                {item.motif_rejet || 'aucun motif précisé.'}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.corriger}
                            onPress={() => navigation.navigate('Identifications', { identificationId: item.id })}
                        >
                            <MaterialCommunityIcons name="pencil-outline" size={18} color="#fff" />
                            <Text style={styles.corrigerTexte}>Corriger et renvoyer</Text>
                        </TouchableOpacity>
                    </>
                )}
            </Carte>
        );
    };

    return (
        <View style={styles.container}>
            <BandeauCache visible={fromCache} />
            <Filtres options={options} valeur={filtre} onChange={changerFiltre} />

            {enFile > 0 && (
                <TouchableOpacity style={styles.file} onPress={() => navigation.navigate('Sync')}>
                    <MaterialCommunityIcons name="cloud-upload-outline" size={18} color="#1D4ED8" />
                    <Text style={styles.fileTexte}>
                        {enFile} envoi{enFile > 1 ? 's' : ''} pas encore synchronisé{enFile > 1 ? 's' : ''} : il{enFile > 1 ? 's' : ''} n'apparaîtr{enFile > 1 ? 'ont' : 'a'} ici qu'après la synchronisation.
                    </Text>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#1D4ED8" />
                </TouchableOpacity>
            )}

            {loading ? (
                <View style={styles.center}><ActivityIndicator size="large" color={UI.vert} /></View>
            ) : (
                <FlatList
                    data={items}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={renderItem}
                    contentContainerStyle={[styles.list, { paddingBottom: margeBas }]}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={rafraichir} colors={[UI.vert]} />}
                    onEndReached={chargerSuite}
                    onEndReachedThreshold={0.4}
                    ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={UI.vert} /> : null}
                    ListEmptyComponent={
                        <View style={styles.empty}>
                            <MaterialCommunityIcons name={erreur ? 'cloud-off-outline' : 'inbox-outline'} size={48} color={UI.icone2} />
                            <Text style={styles.emptyText}>
                                {erreur ?? (filtre === 'REJETE'
                                    ? 'Aucune identification à corriger.'
                                    : 'Aucune identification dans cette catégorie.')}
                            </Text>
                        </View>
                    }
                />
            )}

            <BoutonAjout label="Nouvelle identification" onPress={() => navigation.navigate('Identifications')} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    list: { paddingHorizontal: 16, paddingTop: 12, flexGrow: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    file: {
        flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12,
        padding: 10, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE',
    },
    fileTexte: { flex: 1, fontSize: 13, color: '#1E3A8A' },

    motifBoite: { backgroundColor: '#FEF2F2', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12 },
    motif: { fontSize: 13, lineHeight: 18, color: '#7F1D1D' },
    corriger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 44, borderRadius: 10, backgroundColor: '#B91C1C' },
    corrigerTexte: { color: '#fff', fontWeight: '700', fontSize: 14 },

    empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 12 },
    emptyText: { fontSize: 14, color: UI.texte2, textAlign: 'center' },
});
