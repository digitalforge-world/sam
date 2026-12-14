import React, { useState, useCallback, useMemo } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient from '../../api/client';
import { COLORS } from '../../theme';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import {
    useEnTete, useMargeBas, BarreRecherche, BoutonAjout, Carte, Pastille, BandeauCache, UI,
} from '../../components/ListeUI';

export default function VillagesScreen({ navigation }) {
    const [villages, setVillages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [fromCache, setFromCache] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [recherche, setRecherche] = useState('');
    const margeBas = useMargeBas();

    useEnTete(navigation, 'Villages', loading ? null : `${villages.length} village${villages.length > 1 ? 's' : ''} enregistré${villages.length > 1 ? 's' : ''}`);

    const charger = useCallback(async () => {
        try {
            const res = await apiClient.get('/villages');
            setVillages(res.data.data ?? res.data);
            setFromCache(!!res.fromCache);
            setErreur(null);
        } catch {
            setErreur('Impossible de charger vos villages. Vérifiez votre connexion.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useFocusEffect(useCallback(() => { charger(); }, [charger]));

    const filtres = useMemo(() => {
        const q = recherche.trim().toLowerCase();
        if (!q) return villages;
        return villages.filter((v) =>
            [v.nom, v.canton?.nom, v.prefecture?.nom, v.zone]
                .filter(Boolean).some((x) => String(x).toLowerCase().includes(q)));
    }, [villages, recherche]);

    if (loading) return <LoadingScreen message="Chargement des villages..." />;

    const renderItem = ({ item }) => (
        <Carte
            icone="map-marker-outline"
            couleur={COLORS.villageDark}
            surface={COLORS.villageSurface}
            titre={item.nom}
            lignes={[[item.canton?.nom && `Canton ${item.canton.nom}`, item.prefecture?.nom].filter(Boolean).join(' · ')]}
            pastille={item.zone ? <Pastille label={/^zone/i.test(item.zone) ? item.zone : `Zone ${item.zone}`} /> : null}
            onPress={() => navigation.navigate('VillageDetail', { id: item.id })}
        />
    );

    return (
        <View style={styles.container}>
            <BandeauCache visible={fromCache} />
            <BarreRecherche value={recherche} onChangeText={setRecherche} placeholder="Nom, canton ou préfecture" />
            <FlatList
                data={filtres}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={[styles.list, { paddingBottom: margeBas }]}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); charger(); }} colors={[UI.vert]} />}
                ListEmptyComponent={
                    <EmptyState
                        icon="🏘️"
                        title={erreur ? 'Chargement impossible' : recherche ? 'Aucun résultat' : 'Aucun village'}
                        subtitle={erreur ?? (recherche ? 'Essayez un autre nom.' : 'Enregistrez le premier village de votre zone avec le bouton « Nouveau village ».')}
                    />
                }
            />
            <BoutonAjout label="Nouveau village" onPress={() => navigation.navigate('CreateVillage')} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    list: { paddingHorizontal: 16, paddingTop: 12, flexGrow: 1 },
});
