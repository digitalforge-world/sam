import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import apiClient, { messageErreur } from '../api/client';
import { COLORS, SHADOWS } from '../theme';

// ─────────────────────────────────────────────────────────────
// Briques communes des fiches de consultation (village, organisation,
// producteur, contrôle, identification).
// ─────────────────────────────────────────────────────────────

export const formatDate = (iso, withTime = false) => {
    if (!iso) return null;
    const d = new Date(String(iso).length === 10 ? `${iso}T00:00:00` : iso);
    if (Number.isNaN(d.getTime())) return null;
    return withTime
        ? `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
        : d.toLocaleDateString('fr-FR');
};

export const formatHa = (v) => (v === null || v === undefined || v === '' ? null : `${Number(v).toFixed(4)} ha`);

export const fullName = (p) => (p ? [p.nom ?? p.name, p.prenom].filter(Boolean).join(' ') : null);

/** Image base64 stockée avec ou sans préfixe data: */
export const imageUri = (v, mime = 'image/png') => {
    if (!v) return null;
    return v.startsWith('data:') || v.startsWith('http') ? v : `data:${mime};base64,${v}`;
};

/**
 * Charge une fiche à chaque affichage de l'écran.
 * noCache : réponses volumineuses (photos, signatures) non stockées hors ligne.
 */
export function useFiche(url, { noCache = false } = {}) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [fromCache, setFromCache] = useState(false);

    const load = useCallback(async () => {
        setError(null);
        try {
            const res = await apiClient.get(url, noCache ? { noCache: true } : {});
            setData(res.data);
            setFromCache(!!res.fromCache);
        } catch (e) {
            if (!e.response) {
                setError(noCache
                    ? 'Connexion internet nécessaire pour afficher cette fiche.'
                    : 'Impossible de charger la fiche. Vérifiez votre connexion.');
            } else if (e.response.status === 403) {
                setError("Vous n'avez pas accès à cette fiche.");
            } else {
                setError(messageErreur(e, 'Impossible de charger la fiche.'));
            }
        } finally {
            setLoading(false);
        }
    }, [url, noCache]);

    useFocusEffect(useCallback(() => { load(); }, [load]));

    return { data, loading, error, fromCache, reload: () => { setLoading(true); load(); } };
}

/** Écran d'attente / d'erreur commun ; renvoie null quand les données sont prêtes. */
export function FicheState({ loading, error, onRetry, color = COLORS.primary }) {
    if (loading) {
        return <View style={styles.center}><ActivityIndicator size="large" color={color} /></View>;
    }
    if (error) {
        return (
            <View style={styles.center}>
                <MaterialCommunityIcons name="cloud-alert" size={48} color={COLORS.textDisabled} />
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity style={[styles.retryBtn, { backgroundColor: color }]} onPress={onRetry}>
                    <MaterialCommunityIcons name="refresh" size={18} color="#fff" />
                    <Text style={styles.retryText}>Réessayer</Text>
                </TouchableOpacity>
            </View>
        );
    }
    return null;
}

export function OfflineNote({ visible }) {
    if (!visible) return null;
    return (
        <View style={styles.offline}>
            <MaterialCommunityIcons name="cloud-off-outline" size={15} color="#92400E" />
            <Text style={styles.offlineText}>Hors ligne : dernière version enregistrée sur le téléphone.</Text>
        </View>
    );
}

export function FicheHeader({ icon, color, surface, title, subtitle, children, initiales, footer }) {
    return (
        <View style={styles.header}>
            <View style={styles.headerRow}>
                {initiales ? (
                    <View style={[styles.headerAvatar, { backgroundColor: surface }]}>
                        <Text style={[styles.headerAvatarText, { color }]}>{initiales}</Text>
                    </View>
                ) : (
                    <View style={[styles.headerIcon, { backgroundColor: surface }]}>
                        <MaterialCommunityIcons name={icon} size={30} color={color} />
                    </View>
                )}
                <View style={{ flex: 1 }}>
                    <Text style={styles.headerTitle}>{title}</Text>
                    {!!subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
                    {children}
                </View>
            </View>
            {footer}
        </View>
    );
}

/** Raccourcis sous l'en-tête d'une fiche (ex. Appeler, Identifier, Contrôler). */
export function ActionsRapides({ actions }) {
    return (
        <View style={styles.actions}>
            {actions.map((a) => (
                <TouchableOpacity
                    key={a.label}
                    style={[styles.action, a.disabled && { opacity: 0.45 }]}
                    onPress={a.onPress}
                    disabled={a.disabled}
                    activeOpacity={0.75}
                >
                    <MaterialCommunityIcons name={a.icone} size={22} color="#047857" />
                    <Text style={styles.actionText}>{a.label}</Text>
                </TouchableOpacity>
            ))}
        </View>
    );
}

export function Section({ title, count, children }) {
    return (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>
                {title}{count !== undefined ? ` (${count})` : ''}
            </Text>
            {children}
        </View>
    );
}

export function Row({ icon, label, value, onPress }) {
    const empty = value === null || value === undefined || value === '';
    const content = (
        <View style={styles.row}>
            {icon && <MaterialCommunityIcons name={icon} size={18} color={COLORS.textTertiary} style={styles.rowIcon} />}
            <Text style={styles.rowLabel}>{label}</Text>
            <Text style={[styles.rowValue, empty && styles.rowEmpty, onPress && styles.rowLink]}>
                {empty ? '—' : String(value)}
            </Text>
        </View>
    );
    return onPress && !empty ? <TouchableOpacity onPress={onPress}>{content}</TouchableOpacity> : content;
}

export function BoolRow({ label, value }) {
    return (
        <View style={styles.row}>
            <Text style={[styles.rowLabel, { flex: 1 }]}>{label}</Text>
            <View style={[styles.bool, { backgroundColor: value ? '#DCFCE7' : '#F3F4F6' }]}>
                <Text style={[styles.boolText, { color: value ? '#15803D' : '#6B7280' }]}>{value ? 'Oui' : 'Non'}</Text>
            </View>
        </View>
    );
}

export function ListItem({ icon, color = COLORS.primary, title, subtitle, badge, onPress }) {
    return (
        <TouchableOpacity style={styles.item} onPress={onPress} disabled={!onPress} activeOpacity={0.7}>
            {icon && <MaterialCommunityIcons name={icon} size={20} color={color} style={styles.itemIcon} />}
            <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle} numberOfLines={1}>{title}</Text>
                {!!subtitle && <Text style={styles.itemSubtitle} numberOfLines={2}>{subtitle}</Text>}
            </View>
            {badge}
            {onPress && <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.textDisabled} />}
        </TouchableOpacity>
    );
}

export function EmptyLine({ text }) {
    return <Text style={styles.emptyLine}>{text}</Text>;
}

export function Badge({ label, color, surface, icon }) {
    return (
        <View style={[styles.badge, { backgroundColor: surface }]}>
            {icon && <MaterialCommunityIcons name={icon} size={13} color={color} />}
            <Text style={[styles.badgeText, { color }]}>{label}</Text>
        </View>
    );
}

export const STATUTS_IDENTIFICATION = {
    REJETE: { label: 'Rejetée', color: '#991B1B', surface: '#FEE2E2', icon: 'alert-circle' },
    EN_ATTENTE: { label: 'En attente', color: '#92400E', surface: '#FEF3C7', icon: 'clock-outline' },
    APPROUVE: { label: 'Approuvée', color: '#166534', surface: '#DCFCE7', icon: 'check-decagram' },
};

export function StatutBadge({ statut }) {
    const s = STATUTS_IDENTIFICATION[statut] ?? STATUTS_IDENTIFICATION.EN_ATTENTE;
    return <Badge {...s} />;
}

export function SignatureImage({ uri, height = 140 }) {
    if (!uri) return <EmptyLine text="Aucune signature." />;
    return (
        <View style={[styles.signatureBox, { height }]}>
            <Image source={{ uri }} style={styles.signatureImg} resizeMode="contain" />
        </View>
    );
}

const styles = StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14, backgroundColor: COLORS.background },
    errorText: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center' },
    retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 20 },
    retryText: { color: '#fff', fontWeight: '800' },

    offline: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', paddingHorizontal: 16, paddingVertical: 8 },
    offlineText: { flex: 1, fontSize: 12, color: '#92400E' },

    header: { backgroundColor: '#fff', padding: 16, margin: 12, borderRadius: 16, ...SHADOWS.small },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    headerAvatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
    headerAvatarText: { fontSize: 20, fontWeight: '700' },
    actions: { flexDirection: 'row', gap: 8, marginTop: 14 },
    action: { flex: 1, height: 64, borderRadius: 12, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center', gap: 6 },
    actionText: { fontSize: 13, fontWeight: '700', color: '#065F46' },
    headerIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 19, fontWeight: '800', color: COLORS.textPrimary },
    headerSubtitle: { fontSize: 13, color: COLORS.textTertiary, marginTop: 2 },

    section: { backgroundColor: '#fff', marginHorizontal: 12, marginBottom: 12, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, ...SHADOWS.small },
    sectionTitle: { fontSize: 12, fontWeight: '800', color: '#4B5563', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 },

    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight, gap: 8 },
    rowIcon: { width: 20 },
    rowLabel: { fontSize: 13, color: COLORS.textTertiary, flexShrink: 0, maxWidth: '50%' },
    rowValue: { flex: 1, fontSize: 14, color: COLORS.textPrimary, fontWeight: '600', textAlign: 'right' },
    rowEmpty: { color: COLORS.textDisabled, fontWeight: '400' },
    rowLink: { color: COLORS.secondaryDark },

    bool: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 10 },
    boolText: { fontSize: 12, fontWeight: '800' },

    item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight, gap: 10 },
    itemIcon: { width: 22 },
    itemTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
    itemSubtitle: { fontSize: 12, color: COLORS.textTertiary, marginTop: 1 },
    emptyLine: { fontSize: 13, color: '#6B7280', paddingVertical: 8 },

    badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
    badgeText: { fontSize: 11, fontWeight: '800' },

    signatureBox: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, backgroundColor: '#fff', overflow: 'hidden', marginTop: 4 },
    signatureImg: { width: '100%', height: '100%' },
});
