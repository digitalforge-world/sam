import React, { useState, useCallback, useRef } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient from '../../api/client';
import { COLORS, SPACING, RADIUS } from '../../theme';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { OfflineNote, formatDate, fullName } from '../../components/Fiche';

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
        <TouchableOpacity
            style={styles.card}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('ControleDetail', { id: item.id })}
        >
            <View style={styles.icon}>
                <MaterialCommunityIcons name="clipboard-check" size={22} color={COLORS.controle} />
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{fullName(item.producteur) ?? 'Producteur'}</Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                    {[item.culture?.nom, item.parcelle ? `Parcelle n°${item.parcelle.indice ?? item.parcelle.id}` : null].filter(Boolean).join(' · ')}
                </Text>
                <Text style={styles.cardMeta}>{item.numero} · {formatDate(item.created_at)}</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.border} />
        </TouchableOpacity>
    );

    return (
        <View style={styles.container}>
            <OfflineNote visible={fromCache} />
            <View style={styles.subHeader}>
                <Text style={styles.subHeaderCount}>{total} contrôle(s)</Text>
                <TouchableOpacity style={styles.addButton} onPress={() => navigation.navigate('NouveauControle')} activeOpacity={0.8}>
                    <MaterialCommunityIcons name="plus" size={18} color="#fff" />
                    <Text style={styles.addButtonText}>Nouveau</Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={items}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                onEndReached={suite}
                onEndReachedThreshold={0.4}
                ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={COLORS.controle} /> : null}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); charger(1); }} colors={[COLORS.controle]} />}
                ListEmptyComponent={
                    <EmptyState
                        icon="📋"
                        title={erreur ? 'Chargement impossible' : 'Aucun contrôle'}
                        subtitle={erreur ?? 'Réalisez votre premier contrôle interne avec le bouton « Nouveau ».'}
                    />
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    subHeader: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md, backgroundColor: COLORS.white, elevation: 2,
    },
    subHeaderCount: { fontSize: 13, color: COLORS.textTertiary, fontWeight: '600' },
    addButton: {
        flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.controle,
        paddingHorizontal: SPACING.lg, paddingVertical: 8, borderRadius: RADIUS.full, gap: 4, elevation: 3,
    },
    addButtonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
    list: { padding: SPACING.md, paddingBottom: 40, flexGrow: 1 },
    card: {
        flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.white,
        padding: SPACING.md, borderRadius: RADIUS.lg, marginBottom: SPACING.sm, elevation: 2,
    },
    icon: {
        width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.controleSurface,
        alignItems: 'center', justifyContent: 'center',
    },
    cardTitle: { fontWeight: '800', fontSize: 15, color: COLORS.textPrimary },
    cardSub: { fontSize: 12, color: COLORS.textTertiary, marginTop: 1 },
    cardMeta: { fontSize: 11, color: COLORS.textDisabled, marginTop: 2 },
});
