import React, { useState, useCallback, useMemo } from 'react';
import { View, FlatList, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient from '../../api/client';
import { COLORS } from '../../theme';
import LoadingScreen from '../../components/LoadingScreen';
import EmptyState from '../../components/EmptyState';
import {
    useEnTete, useMargeBas, BarreRecherche, BoutonAjout, Carte, Pastille, BandeauCache, initialesDe, UI,
} from '../../components/ListeUI';

const SEXES = { M: 'Homme', F: 'Femme' };

export default function ProducteursScreen({ navigation }) {
    const [producteurs, setProducteurs] = useState([]);
    const [rejetsParProducteur, setRejetsParProducteur] = useState({});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [fromCache, setFromCache] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [recherche, setRecherche] = useState('');
    const margeBas = useMargeBas();

    useEnTete(navigation, 'Producteurs', loading ? null : `${producteurs.length} producteur${producteurs.length > 1 ? 's' : ''} suivi${producteurs.length > 1 ? 's' : ''}`);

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
        // Repère rouge : identifications rejetées par producteur (facultatif, sans bloquer la liste)
        try {
            const res = await apiClient.get('/identifications', { params: { statut: 'REJETE', per_page: 100 } });
            const parProducteur = {};
            for (const i of res.data?.data ?? []) {
                if (i.producteur_id) parProducteur[i.producteur_id] = (parProducteur[i.producteur_id] ?? 0) + 1;
            }
            setRejetsParProducteur(parProducteur);
        } catch { /* hors ligne : pas de repère */ }
    }, []);

    useFocusEffect(useCallback(() => { charger(); }, [charger]));

    const filtres = useMemo(() => {
        const q = recherche.trim().toLowerCase();
        if (!q) return producteurs;
        return producteurs.filter((p) =>
            [p.nom, p.prenom, p.code, p.telephone, p.village?.nom, p.organisation?.nom]
                .filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
    }, [producteurs, recherche]);

    if (loading) return <LoadingScreen message="Chargement des producteurs..." />;

    const renderItem = ({ item }) => {
        const rejets = rejetsParProducteur[item.id] ?? 0;
        return (
            <Carte
                initiales={initialesDe(item.nom, item.prenom)}
                couleur={UI.vertFonce}
                surface={UI.vertClair}
                titre={`${item.nom ?? ''} ${item.prenom ?? ''}`.trim()}
                lignes={[
                    [item.code, SEXES[item.sexe], item.telephone].filter(Boolean).join(' · '),
                    [item.village?.nom, item.organisation?.nom].filter(Boolean).join(' · '),
                ]}
                pastille={rejets > 0 && (
                    <Pastille
                        label={`${rejets} identification${rejets > 1 ? 's' : ''} rejetée${rejets > 1 ? 's' : ''}`}
                        couleur="#991B1B" fond="#FEE2E2"
                    />
                )}
                onPress={() => navigation.navigate('ProducteurDetail', { id: item.id })}
            />
        );
    };

    return (
        <View style={styles.container}>
            <BandeauCache visible={fromCache} />
            <BarreRecherche value={recherche} onChangeText={setRecherche} placeholder="Nom, code, téléphone ou village" />
            <FlatList
                data={filtres}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderItem}
                contentContainerStyle={[styles.list, { paddingBottom: margeBas }]}
                keyboardShouldPersistTaps="handled"
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); charger(); }} colors={[UI.vert]} />}
                ListEmptyComponent={
                    <EmptyState
                        icon="👨‍🌾"
                        title={erreur ? 'Chargement impossible' : recherche ? 'Aucun résultat' : 'Aucun producteur'}
                        subtitle={erreur ?? (recherche ? 'Essayez un autre nom ou code.' : 'Enregistrez votre premier producteur avec le bouton « Nouveau producteur ».')}
                    />
                }
            />
            <BoutonAjout label="Nouveau producteur" onPress={() => navigation.navigate('CreateProducteur')} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    list: { paddingHorizontal: 16, paddingTop: 12, flexGrow: 1 },
});
