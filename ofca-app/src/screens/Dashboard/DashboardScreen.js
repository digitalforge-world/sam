import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import apiClient, { getQueue } from '../../api/client';
import { MENU_GROUPS } from '../../theme';
import { UI } from '../../components/ListeUI';

const ombre = {
    elevation: 1, shadowColor: '#111827', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
};

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export default function DashboardScreen({ navigation, route }) {
    const insets = useSafeAreaInsets();
    const { setUserToken } = route.params;
    const [userInfo, setUserInfo] = useState(null);
    const [counts, setCounts] = useState({ REJETE: 0, EN_ATTENTE: 0 });
    const [enLigne, setEnLigne] = useState(true);
    const [enFile, setEnFile] = useState(0);

    useEffect(() => NetInfo.addEventListener((s) => setEnLigne(!!s.isConnected)), []);

    const chargerFile = useCallback(async () => {
        const q = await getQueue().catch(() => []);
        setEnFile(q.length);
    }, []);

    useFocusEffect(useCallback(() => {
        SecureStore.getItemAsync('userInfo')
            .then((raw) => raw && setUserInfo(JSON.parse(raw)))
            .catch(() => {});
        // Compteurs « À faire » : identifications rejetées et en attente
        apiClient.get('/identifications', { params: { per_page: 1 } })
            .then((res) => res.data?.counts && setCounts(res.data.counts))
            .catch(() => { /* hors ligne sans cache : on garde la dernière valeur */ });
        chargerFile();
        const t = setInterval(chargerFile, 5000);
        return () => clearInterval(t);
    }, [chargerFile]));

    const h = new Date().getHours();
    const salutation = h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
    const prenom = userInfo?.name?.split(' ')[0] || 'Contrôleur';
    const ouvrirProfil = () => navigation.navigate('Profile', { setUserToken });
    const aFaire = (counts.REJETE ?? 0) + (counts.EN_ATTENTE ?? 0) > 0;

    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={[styles.contenu, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
            showsVerticalScrollIndicator={false}
        >
            {/* ── En-tête ── */}
            <View style={styles.entete}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.salutation}>{salutation},</Text>
                    <Text style={styles.nom} numberOfLines={1}>{prenom}</Text>
                </View>
                <TouchableOpacity
                    style={styles.avatar}
                    onPress={ouvrirProfil}
                    accessibilityLabel="Mon profil, mot de passe et signature"
                >
                    <Text style={styles.avatarTexte}>{prenom[0]?.toUpperCase()}</Text>
                </TouchableOpacity>
            </View>

            {/* ── État de la connexion et des envois ── */}
            {enLigne ? (
                <View style={[styles.etat, ombre]}>
                    <View style={[styles.point, { backgroundColor: '#16A34A' }]} />
                    <View style={{ flex: 1 }}>
                        <Text style={styles.etatTitre}>En ligne</Text>
                        <Text style={styles.etatTexte}>
                            {enFile > 0 ? `${pluriel(enFile, 'opération')} à envoyer` : 'Tout est envoyé au serveur'}
                        </Text>
                    </View>
                    {enFile > 0 && (
                        <TouchableOpacity style={styles.envoyer} onPress={() => navigation.navigate('Sync')}>
                            <MaterialCommunityIcons name="cloud-upload-outline" size={18} color="#fff" />
                            <Text style={styles.envoyerTexte}>Envoyer</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ) : (
                <View style={[styles.etat, styles.etatHorsLigne]}>
                    <View style={[styles.point, { backgroundColor: '#C2410C' }]} />
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.etatTitre, { color: '#9A3412' }]}>Hors ligne</Text>
                        <Text style={[styles.etatTexte, { color: '#7C2D12' }]}>
                            {enFile > 0
                                ? `${pluriel(enFile, 'opération')} gardée${enFile > 1 ? 's' : ''} sur le téléphone, à envoyer dès le retour du réseau`
                                : 'Vos saisies seront gardées sur le téléphone'}
                        </Text>
                    </View>
                </View>
            )}

            {/* ── À faire ── */}
            {aFaire && (
                <View style={styles.groupe}>
                    <Text style={styles.groupeTitre}>À faire</Text>
                    {counts.REJETE > 0 && (
                        <TouchableOpacity
                            style={[styles.tache, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                            onPress={() => navigation.navigate('MesIdentifications', { statut: 'REJETE' })}
                        >
                            <View style={[styles.tacheIcone, { backgroundColor: '#DC2626' }]}>
                                <MaterialCommunityIcons name="exclamation-thick" size={20} color="#fff" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.tacheTitre, { color: '#991B1B' }]}>
                                    {pluriel(counts.REJETE, 'identification')} rejetée{counts.REJETE > 1 ? 's' : ''}
                                </Text>
                                <Text style={[styles.tacheTexte, { color: '#7F1D1D' }]}>Lire le motif, corriger et renvoyer</Text>
                            </View>
                            <MaterialCommunityIcons name="chevron-right" size={22} color="#991B1B" />
                        </TouchableOpacity>
                    )}
                    {counts.EN_ATTENTE > 0 && (
                        <TouchableOpacity
                            style={[styles.tache, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}
                            onPress={() => navigation.navigate('MesIdentifications', { statut: 'EN_ATTENTE' })}
                        >
                            <View style={[styles.tacheIcone, { backgroundColor: '#B45309' }]}>
                                <MaterialCommunityIcons name="clock-outline" size={20} color="#fff" />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.tacheTitre, { color: '#92400E' }]}>{counts.EN_ATTENTE} en attente de validation</Text>
                                <Text style={[styles.tacheTexte, { color: '#78350F' }]}>Envoyées, pas encore vérifiées</Text>
                            </View>
                            <MaterialCommunityIcons name="chevron-right" size={22} color="#92400E" />
                        </TouchableOpacity>
                    )}
                </View>
            )}

            {/* ── Actions du quotidien ── */}
            <View style={styles.actions}>
                <TouchableOpacity style={[styles.action, { backgroundColor: UI.vert }]} onPress={() => navigation.navigate('Identifications')}>
                    <View style={[styles.actionIcone, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                        <MaterialCommunityIcons name="plus" size={22} color="#fff" />
                    </View>
                    <Text style={[styles.actionTexte, { color: '#fff' }]}>Nouvelle identification</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.action, styles.actionSecondaire]} onPress={() => navigation.navigate('NouveauControle')}>
                    <View style={[styles.actionIcone, { backgroundColor: UI.vertClair }]}>
                        <MaterialCommunityIcons name="plus" size={22} color={UI.vert} />
                    </View>
                    <Text style={[styles.actionTexte, { color: UI.vertFonce }]}>Nouveau contrôle</Text>
                </TouchableOpacity>
            </View>

            {/* ── Modules regroupés ── */}
            {MENU_GROUPS.map((g) => (
                <View key={g.title} style={styles.groupe}>
                    <Text style={styles.groupeTitre}>{g.title}</Text>
                    <View style={styles.grille}>
                        {g.items.map((m) => (
                            <TouchableOpacity
                                key={m.title}
                                style={[styles.tuile, ombre]}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate(m.route, m.params)}
                            >
                                <View style={[styles.tuileIcone, { backgroundColor: m.surface }]}>
                                    <MaterialCommunityIcons name={m.icon} size={22} color={m.color} />
                                </View>
                                <Text style={styles.tuileTexte} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                                    {m.title}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            ))}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: UI.fond },
    contenu: { paddingHorizontal: 16, gap: 14 },

    entete: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    salutation: { fontSize: 14, color: UI.texte2 },
    nom: { fontSize: 24, fontWeight: '900', color: UI.texte },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: UI.vert, alignItems: 'center', justifyContent: 'center' },
    avatarTexte: { color: '#fff', fontSize: 18, fontWeight: '700' },

    etat: {
        flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff',
        borderRadius: 14, paddingVertical: 10, paddingLeft: 14, paddingRight: 10, minHeight: 64,
    },
    etatHorsLigne: { backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA', paddingRight: 14 },
    point: { width: 10, height: 10, borderRadius: 5 },
    etatTitre: { fontSize: 15, fontWeight: '700', color: UI.texte },
    etatTexte: { fontSize: 13, color: UI.texte2, marginTop: 2 },
    envoyer: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 14, borderRadius: 10, backgroundColor: UI.vert },
    envoyerTexte: { color: '#fff', fontSize: 14, fontWeight: '700' },

    groupe: { gap: 8 },
    groupeTitre: { fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: UI.texte2 },

    tache: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1 },
    tacheIcone: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    tacheTitre: { fontSize: 15, fontWeight: '700' },
    tacheTexte: { fontSize: 13, marginTop: 2 },

    actions: { flexDirection: 'row', gap: 10 },
    action: { flex: 1, minHeight: 96, padding: 14, borderRadius: 16, gap: 10 },
    actionSecondaire: { backgroundColor: '#fff', borderWidth: 2, borderColor: UI.vert, padding: 12 },
    actionIcone: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    actionTexte: { fontSize: 15, fontWeight: '700', lineHeight: 19 },

    grille: { flexDirection: 'row', gap: 10 },
    tuile: { flex: 1, height: 80, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 4 },
    tuileIcone: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    tuileTexte: { fontSize: 13, fontWeight: '500', color: UI.texte },
});
