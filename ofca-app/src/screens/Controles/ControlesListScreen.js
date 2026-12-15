import React, { useState, useCallback, useRef } from 'react';
import { View, FlatList, StyleSheet, RefreshControl, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient from '../../api/client';
import { COLORS } from '../../theme';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { formatDate, fullName } from '../../components/Fiche';
import { useEnTete, useMargeBas, BoutonAjout, Carte, BandeauCache, UI } from '../../components/ListeUI';

export default function ControlesListScreen({ navigation }) {
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [fromCache, setFromCache] = useState(false);
    const [erreur, setErreur] = useState(null);
    const requestId = useRef(0);
    const margeBas = useMargeBas();

    useEnTete(navigation, 'Contrôles internes', loading ? null : `${total} contrôle${total > 1 ? 's' : ''}`);

    const charger = useCallback(async (numeroPage = 1) => {
        const rid = ++requestId.current;
        try {
            const res = await apiClient.get('/controles', { params: { page: numeroPage, per_page: 30 } });
            if (rid !== requestId.current) return;
            const body = res.data ?? {};
            setItems((prev) => (numeroPage === 1 ? body.data ?? [] : [...prev, ...(body.data ?? [])]));
            setTotal(body.total ?? 0);
            setPage(body.current_page ?? numeroPage);
            setLastPage(body.last_page ?? numeroPage);
            setFromCache(!!res.fromCache);
            setErreur(null);
        } catch {
            if (rid === requestId.current && numeroPage === 1) setErreur('Impossible de charger vos contrôles. Vérifiez votre connexion.');
        } finally {
            if (rid === requestId.current) {
                setLoading(false);
                setRefreshing(false);
                setLoadingMore(false);
            }
        }
    }, []);

    useFocusEffect(useCallback(() => { charger(1); }, [charger]));

    const suite = () => {
        if (loadingMore || page >= lastPage) return;
        setLoadingMore(true);
        charger(page + 1);
    };

    if (loading) return <LoadingScreen message="Chargement des contrôles..." />;

    const renderItem = ({ item }) => (
        <Carte
            icone="clipboard-check-outline"
            couleur={COLORS.controleDark}
            surface={COLORS.controleSurface}
            titre={fullName(item.producteur) ?? 'Producteur'}
            lignes={[
                [item.culture?.nom, item.parcelle ? `Parcelle n°${item.parcelle.indice ?? item.parcelle.id}` : null].filter(Boolean).join(' · '),
                `${formatDate(item.created_at) ?? ''} · ${item.numero}`,
            ]}
            onPress={() => navigation.navigate('ControleDetail', { id: item.id })}
        />
    );

    return (
        <View style={styles.container}>
            <BandeauCache visible={fromCache} />
            <FlatList
                data={items}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={[styles.list, { paddingBottom: margeBas }]}
                onEndReached={suite}
                onEndReachedThreshold={0.4}
                ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={UI.vert} /> : null}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); charger(1); }} colors={[UI.vert]} />}
                ListEmptyComponent={
                    <EmptyState
                        icon="📋"
                        title={erreur ? 'Chargement impossible' : 'Aucun contrôle'}
                        subtitle={erreur ?? 'Réalisez votre premier contrôle interne avec le bouton « Nouveau contrôle ».'}
                    />
                }
            />
            <BoutonAjout label="Nouveau contrôle" onPress={() => navigation.navigate('NouveauControle')} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    list: { paddingHorizontal: 16, paddingTop: 12, flexGrow: 1 },
});
