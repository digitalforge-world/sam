import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, FlatList, StyleSheet, TouchableOpacity, TextInput, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient from '../../api/client';
import { COLORS, SPACING, RADIUS } from '../../theme';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import { OfflineNote } from '../../components/Fiche';

const SEXES = { M: 'Homme', F: 'Femme' };

export default function ProducteursScreen({ navigation }) {
    const [producteurs, setProducteurs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [fromCache, setFromCache] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [recherche, setRecherche] = useState('');

    const charger = useCallback(async () => {
        try {
            const res = await apiClient.get('/producteurs');
            setProducteurs(res.data.data ?? res.data);
            setFromCache(!!res.fromCache);
            setErreur(null);
        } catch {
            setErreur('Impossible de charger vos producteurs. Vérifiez votre connexion.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(useCallback(() => { charger(); }, [charger]));

    const filtres = useMemo(() => {
        const q = recherche.trim().toLowerCase();
        if (!q) return producteurs;
        return producteurs.filter((p) =>
            [p.nom, p.prenom, p.code, p.telephone, p.village?.nom]
                .filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
    }, [producteurs, recherche]);

    if (loading) return <LoadingScreen message="Chargement des producteurs..." />;

    const renderItem = ({ item }) => (
        <TouchableOpacity
            style={styles.card}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('ProducteurDetail', { id: item.id })}
        >
            <View style={styles.avatar}>
                <Text style={styles.avatarText}>{(item.nom?.[0] ?? '') + (item.prenom?.[0] ?? '')}</Text>
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{item.nom} {item.prenom}</Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                    {[item.code, SEXES[item.sexe], item.telephone].filter(Boolean).join(' · ')}
                </Text>
                {(item.village || item.organisation) && (
                    <Text style={styles.cardMeta} numberOfLines={1}>
                        {[item.village?.nom, item.organisation?.nom].filter(Boolean).join(' · ')}
                    </Text>
                )}
            </View>
            <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.border} />
        </TouchableOpacity>
    );

    return (
        <View style={styles.container}>
            <OfflineNote visible={fromCache} />
            <View style={styles.subHeader}>
                <Text style={styles.subHeaderCount}>{producteurs.length} producteur(s)</Text>
                <TouchableOpacity style={styles.addButton} onPress={() => navigation.navigate('CreateProducteur')} activeOpacity={0.8}>
                    <MaterialCommunityIcons name="plus" size={18} color="#fff" />
                    <Text style={styles.addButtonText}>Nouveau</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
                <MaterialCommunityIcons name="magnify" size={20} color={COLORS.textTertiary} />
                <TextInput
                    style={styles.searchInput}
                    value={recherche}
                    onChangeText={setRecherche}
                    placeholder="Rechercher (nom, code, téléphone, village)"
                    placeholderTextColor={COLORS.textDisabled}
                />
                {!!recherche && (
                    <TouchableOpacity onPress={() => setRecherche('')} hitSlop={8}>
                        <MaterialCommunityIcons name="close-circle" size={18} color={COLORS.textDisabled} />
                    </TouchableOpacity>
                )}
            </View>

            <FlatList
                data={filtres}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); charger(); }} colors={[COLORS.producteur]} />}
                ListEmptyComponent={
                    <EmptyState
                        icon="👨‍🌾"
                        title={erreur ? 'Chargement impossible' : recherche ? 'Aucun résultat' : 'Aucun producteur'}
                        subtitle={erreur ?? (recherche ? 'Essayez un autre nom ou code.' : 'Enregistrez votre premier producteur avec le bouton « Nouveau ».')}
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
        flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.producteur,
        paddingHorizontal: SPACING.lg, paddingVertical: 8, borderRadius: RADIUS.full, gap: 4, elevation: 3,
    },
    addButtonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
    searchBox: {
        flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff',
        margin: SPACING.md, marginBottom: 0, paddingHorizontal: 12, borderRadius: RADIUS.lg,
        borderWidth: 1, borderColor: COLORS.border,
    },
    searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary },
    list: { padding: SPACING.md, paddingBottom: 40, flexGrow: 1 },
    card: {
        flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.white,
        padding: SPACING.md, borderRadius: RADIUS.lg, marginBottom: SPACING.sm, elevation: 2,
    },
    avatar: {
        width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.producteurSurface,
        alignItems: 'center', justifyContent: 'center',
    },
    avatarText: { color: COLORS.producteur, fontWeight: '800', fontSize: 15, textTransform: 'uppercase' },
    cardTitle: { fontWeight: '800', fontSize: 15, color: COLORS.textPrimary },
    cardSub: { fontSize: 12, color: COLORS.textTertiary, marginTop: 1 },
    cardMeta: { fontSize: 11, color: COLORS.textDisabled, marginTop: 2 },
});
