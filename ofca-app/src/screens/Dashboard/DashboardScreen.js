import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, Animated } from 'react-native';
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

const BANNIERE = require('../../../assets/accueil-bio.png');

// Pastille rouge qui clignote tant que des identifications attendent une décision
function PastilleClignotante({ valeur }) {
    const opacite = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        const boucle = Animated.loop(Animated.sequence([
            Animated.timing(opacite, { toValue: 0.2, duration: 550, useNativeDriver: true }),
            Animated.timing(opacite, { toValue: 1, duration: 550, useNativeDriver: true }),
        ]));
        boucle.start();
        return () => boucle.stop();
    }, [opacite]);

    return (
        <Animated.View style={[styles.pastille, { opacity: opacite }]} pointerEvents="none">
            <Text style={styles.pastilleTexte}>{valeur > 99 ? '99+' : valeur}</Text>
        </Animated.View>
    );
}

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

    // « À faire » : les rejetées passent en premier (à corriger), puis les en attente
    const rejetees = counts.REJETE ?? 0;
    const enAttente = counts.EN_ATTENTE ?? 0;
    const aFaire = rejetees + enAttente;
    const ouvrirAFaire = () => navigation.navigate('MesIdentifications', { statut: rejetees > 0 ? 'REJETE' : 'EN_ATTENTE' });
    const libelleAFaire = [
        enAttente > 0 && `${enAttente} en attente de validation`,
        rejetees > 0 && `${pluriel(rejetees, 'identification')} rejetée${rejetees > 1 ? 's' : ''}`,
    ].filter(Boolean).join(', ') || 'Aucune identification en attente';

    const libelleConnexion = `${enLigne ? 'En ligne' : 'Hors ligne'}${enFile > 0 ? `, ${pluriel(enFile, 'opération')} à envoyer` : ''}`;

    return (
        <ScrollView
            style={styles.root}
            contentContainerStyle={[styles.contenu, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
            showsVerticalScrollIndicator={false}
        >
            {/* ── En-tête ── */}
            <View style={styles.entete}>
                <View style={{ flex: 1 }}>
                    <View style={styles.ligneSalutation}>
                        <Text style={styles.salutation}>{salutation},</Text>
                        {/* Point de connexion : vert = en ligne, orange = hors ligne */}
                        <TouchableOpacity
                            style={styles.connexion}
                            onPress={() => navigation.navigate('Sync')}
                            hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
                            accessibilityRole="button"
                            accessibilityLabel={libelleConnexion}
                        >
                            <View style={[styles.point, enLigne ? styles.pointEnLigne : styles.pointHorsLigne]} />
                            {enFile > 0 && (
                                <View style={styles.file}>
                                    <MaterialCommunityIcons name="cloud-upload-outline" size={13} color="#B45309" />
                                    <Text style={styles.fileTexte}>{enFile}</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.nom} numberOfLines={1}>{prenom}</Text>
                </View>
                {/* À faire : cercle « en attente » avec pastille rouge clignotante */}
                <TouchableOpacity
                    style={[styles.cercle, aFaire > 0 ? styles.cercleActif : ombre]}
                    onPress={ouvrirAFaire}
                    accessibilityRole="button"
                    accessibilityLabel={libelleAFaire}
                >
                    <MaterialCommunityIcons name="history" size={24} color={aFaire > 0 ? '#B45309' : UI.texte2} />
                    {aFaire > 0 && <PastilleClignotante valeur={aFaire} />}
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.avatar}
                    onPress={ouvrirProfil}
                    accessibilityLabel="Mon profil, mot de passe et signature"
                >
                    <Text style={styles.avatarTexte}>{prenom[0]?.toUpperCase()}</Text>
                </TouchableOpacity>
            </View>

            {/* ── Bannière ── */}
            <View style={[styles.banniere, ombre]}>
                <Image source={BANNIERE} style={styles.banniereImage} resizeMode="contain" accessibilityIgnoresInvertColors />
                <View style={{ flex: 1 }}>
                    <Text style={styles.banniereTitre}>Cultivons le bio, ensemble</Text>
                    <Text style={styles.banniereTexte}>Chaque producteur identifié, chaque parcelle contrôlée : du champ au certificat.</Text>
                </View>
            </View>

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

    entete: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    ligneSalutation: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    salutation: { fontSize: 14, color: UI.texte2 },
    nom: { fontSize: 24, fontWeight: '900', color: UI.texte },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: UI.vert, alignItems: 'center', justifyContent: 'center' },
    avatarTexte: { color: '#fff', fontSize: 18, fontWeight: '700' },

    connexion: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    point: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
    pointEnLigne: { backgroundColor: '#16A34A', borderColor: '#BBF7D0' },
    pointHorsLigne: { backgroundColor: '#C2410C', borderColor: '#FED7AA' },
    file: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: '#FFFBEB' },
    fileTexte: { fontSize: 12, fontWeight: '700', color: '#B45309' },

    cercle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
    cercleActif: { backgroundColor: '#FFFBEB', borderWidth: 1.5, borderColor: '#FDE68A' },
    pastille: {
        position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9,
        backgroundColor: '#DC2626', borderWidth: 2, borderColor: UI.fond, alignItems: 'center', justifyContent: 'center',
    },
    pastilleTexte: { color: '#fff', fontSize: 10, fontWeight: '800', lineHeight: 12 },

    banniere: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 16, padding: 12, paddingRight: 16 },
    banniereImage: { width: 92, height: 92 },
    banniereTitre: { fontSize: 16, fontWeight: '800', color: UI.vertFonce },
    banniereTexte: { fontSize: 13, lineHeight: 18, color: UI.texte2, marginTop: 4 },

    groupe: { gap: 8 },
    groupeTitre: { fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', color: UI.texte2 },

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
