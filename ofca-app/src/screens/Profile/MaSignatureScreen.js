import React, { useState, useRef, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ActivityIndicator, Image, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import SignatureScreen from 'react-native-signature-canvas';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient from '../../api/client';
import { COLORS, RADIUS, SPACING } from '../../theme';

// Copie locale : la signature reste visible hors ligne
export const SIGNATURE_CACHE_KEY = 'ma_signature';

const PAD_STYLE = `.m-signature-pad { border:none; box-shadow:none; height:100%; }
.m-signature-pad--footer { display:none; }
body,html { height:100%; overflow:hidden; background:#fff; }`;

export default function MaSignatureScreen() {
    const [signature, setSignature] = useState(null);
    const [loading, setLoading] = useState(true);
    const [mode, setMode] = useState('voir'); // 'voir' | 'signer'
    const [saving, setSaving] = useState(false);
    const padRef = useRef(null);

    const charger = useCallback(async () => {
        const locale = await AsyncStorage.getItem(SIGNATURE_CACHE_KEY).catch(() => null);
        if (locale) setSignature(locale);
        try {
            // noCache : ne pas copier l'image dans le cache API partagé
            const res = await apiClient.get('/user/signature', { noCache: true });
            const sig = res.data?.signature ?? null;
            setSignature(sig);
            if (sig) await AsyncStorage.setItem(SIGNATURE_CACHE_KEY, sig);
            else await AsyncStorage.removeItem(SIGNATURE_CACHE_KEY);
        } catch {
            /* hors ligne : on garde la copie locale */
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(useCallback(() => { charger(); }, [charger]));

    const enLigne = async () => {
        if ((await NetInfo.fetch()).isConnected) return true;
        Alert.alert('Connexion requise', 'Connectez-vous à internet pour enregistrer votre signature.');
        return false;
    };

    const enregistrer = async (dataUrl) => {
        if (!(await enLigne())) return;
        setSaving(true);
        try {
            await apiClient.put('/user/signature', { signature: dataUrl });
            await AsyncStorage.setItem(SIGNATURE_CACHE_KEY, dataUrl);
            setSignature(dataUrl);
            setMode('voir');
            Alert.alert('Signature enregistrée ✅');
        } catch (e) {
            Alert.alert('Erreur', e.response?.data?.message || "Impossible d'enregistrer la signature.");
        } finally {
            setSaving(false);
        }
    };

    const supprimer = () => {
        Alert.alert('Supprimer ma signature ?', 'Vous pourrez en créer une nouvelle à tout moment.', [
            { text: 'Annuler', style: 'cancel' },
            {
                text: 'Supprimer', style: 'destructive', onPress: async () => {
                    if (!(await enLigne())) return;
                    setSaving(true);
                    try {
                        await apiClient.delete('/user/signature');
                        await AsyncStorage.removeItem(SIGNATURE_CACHE_KEY);
                        setSignature(null);
                    } catch (e) {
                        Alert.alert('Erreur', e.response?.data?.message || 'Impossible de supprimer la signature.');
                    } finally {
                        setSaving(false);
                    }
                },
            },
        ]);
    };

    if (loading && !signature) {
        return <View style={styles.center}><ActivityIndicator size="large" color={COLORS.signature} /></View>;
    }

    if (mode === 'signer') {
        return (
            <View style={styles.container}>
                <Text style={styles.consigne}>Signez dans le cadre ci-dessous avec le doigt.</Text>
                <View style={styles.pad}>
                    <SignatureScreen
                        ref={padRef}
                        onOK={enregistrer}
                        onEmpty={() => Alert.alert('Signature vide', "Signez dans le cadre avant d'enregistrer.")}
                        descriptionText=""
                        webStyle={PAD_STYLE}
                    />
                </View>
                <View style={styles.btns}>
                    <TouchableOpacity style={[styles.btn, styles.btnGris]} onPress={() => padRef.current?.clearSignature()} disabled={saving}>
                        <MaterialCommunityIcons name="eraser" size={20} color="#fff" />
                        <Text style={styles.btnText}>Effacer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.btn, styles.btnPrincipal, saving && { opacity: 0.6 }]} onPress={() => padRef.current?.readSignature()} disabled={saving}>
                        {saving ? <ActivityIndicator color="#fff" /> : (
                            <>
                                <MaterialCommunityIcons name="check-circle" size={20} color="#fff" />
                                <Text style={styles.btnText}>Enregistrer</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
                <TouchableOpacity style={styles.annuler} onPress={() => setMode('voir')} disabled={saving}>
                    <Text style={styles.annulerText}>Annuler</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <ScrollView style={styles.container} contentContainerStyle={{ padding: SPACING.lg }}>
            <View style={styles.card}>
                <Text style={styles.titre}>Ma signature</Text>
                {signature ? (
                    <View style={styles.apercu}>
                        <Image source={{ uri: signature }} style={styles.image} resizeMode="contain" />
                    </View>
                ) : (
                    <View style={[styles.apercu, styles.vide]}>
                        <MaterialCommunityIcons name="draw" size={36} color={COLORS.textDisabled} />
                        <Text style={styles.videText}>Vous n'avez pas encore de signature.</Text>
                    </View>
                )}
            </View>

            <TouchableOpacity style={[styles.btn, styles.btnLarge]} onPress={() => setMode('signer')} disabled={saving}>
                <MaterialCommunityIcons name={signature ? 'pencil' : 'draw'} size={20} color="#fff" />
                <Text style={styles.btnText}>{signature ? 'Modifier ma signature' : 'Signer'}</Text>
            </TouchableOpacity>

            {signature && (
                <TouchableOpacity style={styles.supprimer} onPress={supprimer} disabled={saving}>
                    <MaterialCommunityIcons name="trash-can-outline" size={18} color={COLORS.error} />
                    <Text style={styles.supprimerText}>Supprimer ma signature</Text>
                </TouchableOpacity>
            )}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background },
    card: { backgroundColor: '#fff', borderRadius: RADIUS.xl, padding: SPACING.lg, elevation: 2 },
    titre: { fontSize: 12, fontWeight: '800', color: COLORS.textDisabled, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 },
    apercu: { height: 180, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, backgroundColor: '#fff', overflow: 'hidden' },
    image: { width: '100%', height: '100%' },
    vide: { alignItems: 'center', justifyContent: 'center', gap: 8, borderStyle: 'dashed' },
    videText: { fontSize: 13, color: COLORS.textTertiary },
    consigne: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', marginTop: SPACING.lg },
    pad: { height: 300, margin: SPACING.lg, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden', backgroundColor: '#fff', elevation: 3 },
    btns: { flexDirection: 'row', gap: 12, paddingHorizontal: SPACING.lg },
    btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: RADIUS.lg, paddingVertical: 14 },
    btnLarge: { marginTop: SPACING.xl, backgroundColor: COLORS.signature },
    btnGris: { flex: 1, backgroundColor: '#757575' },
    btnPrincipal: { flex: 2, backgroundColor: COLORS.signature },
    btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
    annuler: { alignItems: 'center', padding: SPACING.lg },
    annulerText: { color: COLORS.textTertiary, fontWeight: '700', fontSize: 15 },
    supprimer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: SPACING.lg },
    supprimerText: { color: COLORS.error, fontWeight: '700' },
});
