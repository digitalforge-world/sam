import React, { useState } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert,
    ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient, { messageErreur } from '../../api/client';
import { COLORS, RADIUS, SPACING } from '../../theme';

function PasswordField({ label, value, onChange, error, visible, onToggle }) {
    return (
        <View style={styles.group}>
            <Text style={styles.label}>{label}</Text>
            <View style={[styles.inputRow, error && styles.inputError]}>
                <TextInput
                    style={styles.input}
                    value={value}
                    onChangeText={onChange}
                    secureTextEntry={!visible}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
                <TouchableOpacity onPress={onToggle} hitSlop={10}>
                    <MaterialCommunityIcons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={COLORS.textTertiary} />
                </TouchableOpacity>
            </View>
            {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
    );
}

export default function ChangePasswordScreen({ navigation }) {
    const [actuel, setActuel] = useState('');
    const [nouveau, setNouveau] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [visibles, setVisibles] = useState({});
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const toggle = (k) => setVisibles((v) => ({ ...v, [k]: !v[k] }));

    const enregistrer = async () => {
        const e = {};
        if (!actuel) e.current_password = 'Saisissez votre mot de passe actuel.';
        if (nouveau.length < 8) e.password = 'Au moins 8 caractères.';
        else if (nouveau === actuel) e.password = "Doit être différent de l'ancien.";
        if (confirmation !== nouveau) e.password_confirmation = 'La confirmation ne correspond pas.';
        setErrors(e);
        if (Object.keys(e).length) return;

        if (!(await NetInfo.fetch()).isConnected) {
            Alert.alert('Connexion requise', 'Connectez-vous à internet pour changer votre mot de passe.');
            return;
        }

        setSaving(true);
        try {
            await apiClient.put('/user/password', {
                current_password: actuel, password: nouveau, password_confirmation: confirmation,
            });
            Alert.alert(
                'Mot de passe modifié ✅',
                'Utilisez désormais ce nouveau mot de passe pour vous connecter. Vos autres appareils ont été déconnectés.',
                [{ text: 'OK', onPress: () => navigation.goBack() }],
            );
        } catch (err) {
            const data = err.response?.data;
            if (data?.errors) {
                setErrors(Object.fromEntries(Object.entries(data.errors).map(([k, v]) => [k, v[0]])));
            } else {
                Alert.alert('Erreur', messageErreur(err, 'Impossible de changer le mot de passe.'));
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView style={styles.container} contentContainerStyle={{ padding: SPACING.lg }} keyboardShouldPersistTaps="handled">
                <View style={styles.card}>
                    <PasswordField label="Mot de passe actuel" value={actuel} onChange={setActuel}
                        error={errors.current_password} visible={visibles.a} onToggle={() => toggle('a')} />
                    <PasswordField label="Nouveau mot de passe (8 caractères minimum)" value={nouveau} onChange={setNouveau}
                        error={errors.password} visible={visibles.n} onToggle={() => toggle('n')} />
                    <PasswordField label="Confirmer le nouveau mot de passe" value={confirmation} onChange={setConfirmation}
                        error={errors.password_confirmation} visible={visibles.c} onToggle={() => toggle('c')} />
                </View>

                <TouchableOpacity style={[styles.btn, saving && { opacity: 0.6 }]} onPress={enregistrer} disabled={saving}>
                    {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Changer le mot de passe</Text>}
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
    inputRow: {
        flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: COLORS.border,
        borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, backgroundColor: COLORS.background,
    },
    input: { flex: 1, paddingVertical: 11, fontSize: 15, color: COLORS.textPrimary },
    inputError: { borderColor: COLORS.error },
    error: { color: COLORS.error, fontSize: 12, marginTop: 4 },
    btn: { backgroundColor: COLORS.primary, borderRadius: RADIUS.lg, height: 54, alignItems: 'center', justifyContent: 'center', marginTop: SPACING.xl },
    btnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
