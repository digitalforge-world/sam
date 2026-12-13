import React, { useState, useEffect } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert,
    ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import NetInfo from '@react-native-community/netinfo';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient, { messageErreur } from '../../api/client';
import { COLORS, RADIUS, SPACING } from '../../theme';

export default function EditProfileScreen({ navigation }) {
    const [name, setName] = useState('');
    const [prenom, setPrenom] = useState('');
    const [email, setEmail] = useState('');
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        SecureStore.getItemAsync('userInfo').then((raw) => {
            if (!raw) return;
            const u = JSON.parse(raw);
            setName(u.name ?? '');
            setPrenom(u.prenom ?? '');
            setEmail(u.email ?? '');
        }).catch(() => {});
    }, []);

    const enregistrer = async () => {
        const e = {};
        if (!name.trim()) e.name = 'Le nom est obligatoire.';
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Adresse email invalide.';
        setErrors(e);
        if (Object.keys(e).length) return;

        if (!(await NetInfo.fetch()).isConnected) {
            Alert.alert('Connexion requise', 'Connectez-vous à internet pour modifier votre profil.');
            return;
        }

        setSaving(true);
        try {
            const res = await apiClient.put('/user', { name: name.trim(), prenom: prenom.trim() || null, email: email.trim() });
            const user = res.data?.user;
            if (user) {
                const raw = await SecureStore.getItemAsync('userInfo');
                await SecureStore.setItemAsync('userInfo', JSON.stringify({ ...(raw ? JSON.parse(raw) : {}), ...user }));
            }
            Alert.alert('Profil mis à jour ✅', 'Vos informations ont été enregistrées.', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (err) {
            const data = err.response?.data;
            if (data?.errors) {
                setErrors(Object.fromEntries(Object.entries(data.errors).map(([k, v]) => [k, v[0]])));
            } else {
                Alert.alert('Erreur', messageErreur(err, "Impossible d'enregistrer le profil."));
            }
        } finally {
            setSaving(false);
        }
    };

    const champ = (label, value, onChange, key, props = {}) => (
        <View style={styles.group}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
                style={[styles.input, errors[key] && styles.inputError]}
                value={value}
                onChangeText={(t) => { onChange(t); if (errors[key]) setErrors({ ...errors, [key]: null }); }}
                placeholderTextColor={COLORS.textDisabled}
                {...props}
            />
            {!!errors[key] && <Text style={styles.error}>{errors[key]}</Text>}
        </View>
    );

    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView style={styles.container} contentContainerStyle={{ padding: SPACING.lg }} keyboardShouldPersistTaps="handled">
                <View style={styles.card}>
                    {champ('Nom *', name, setName, 'name', { autoCapitalize: 'words' })}
                    {champ('Prénom', prenom, setPrenom, 'prenom', { autoCapitalize: 'words' })}
                    {champ('Adresse email *', email, setEmail, 'email', {
                        keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false,
                    })}
                    <Text style={styles.hint}>
                        <MaterialCommunityIcons name="information-outline" size={13} /> L'adresse email sert d'identifiant de connexion.
                    </Text>
                </View>

                <TouchableOpacity style={[styles.btn, saving && { opacity: 0.6 }]} onPress={enregistrer} disabled={saving}>
                    {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Enregistrer</Text>}
                </TouchableOpacity>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.background },
    card: { backgroundColor: '#fff', borderRadius: RADIUS.xl, padding: SPACING.lg, elevation: 2 },
    group: { marginBottom: SPACING.lg },
    label: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 6 },
    input: {
        borderWidth: 1.5, borderColor: COLORS.border, borderRadius: RADIUS.md,
        paddingHorizontal: SPACING.md, paddingVertical: 11, fontSize: 15, color: COLORS.textPrimary, backgroundColor: COLORS.background,
    },
    inputError: { borderColor: COLORS.error },
    error: { color: COLORS.error, fontSize: 12, marginTop: 4 },
    hint: { fontSize: 12, color: COLORS.textTertiary },
    btn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.lg, height: 54, alignItems: 'center', justifyContent: 'center', marginTop: SPACING.xl },
    btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
