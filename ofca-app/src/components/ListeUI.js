import React, { useLayoutEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ─────────────────────────────────────────────────────────────
// Briques communes des listes (producteurs, villages, organisations,
// identifications, contrôles) : même en-tête, recherche, cartes, bouton « Nouveau ».
// Couleurs choisies pour un contraste ≥ 4,5:1 (lisible au soleil).
// ─────────────────────────────────────────────────────────────

export const UI = {
    vert: '#047857',
    vertFonce: '#065F46',
    vertClair: '#ECFDF5',
    texte: '#111827',
    texte2: '#4B5563',
    icone2: '#6B7280',
    bordure: '#D1D5DB',
    fond: '#F3F4F6',
};

/** En-tête de l'écran : titre + sous-titre (ex. « 5 producteurs »). */
export function useEnTete(navigation, titre, sousTitre) {
    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: () => (
                <View style={{ flexShrink: 1 }}>
                    <Text style={styles.enTeteTitre} numberOfLines={1}>{titre}</Text>
                    {!!sousTitre && <Text style={styles.enTeteSous} numberOfLines={1}>{sousTitre}</Text>}
                </View>
            ),
        });
    }, [navigation, titre, sousTitre]);
}

/** Espace à laisser sous une liste : bouton « Nouveau » + barre Android. */
export function useMargeBas() {
    const insets = useSafeAreaInsets();
    return insets.bottom + 96;
}

export function BarreRecherche({ value, onChangeText, placeholder }) {
    return (
        <View style={styles.recherche}>
            <MaterialCommunityIcons name="magnify" size={22} color={UI.texte2} />
            <TextInput
                style={styles.rechercheInput}
                value={value}
                onChangeText={onChangeText}
                placeholder={placeholder}
                placeholderTextColor={UI.icone2}
                accessibilityLabel={placeholder}
                returnKeyType="search"
                autoCorrect={false}
            />
            {!!value && (
                <TouchableOpacity onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Effacer la recherche">
                    <MaterialCommunityIcons name="close-circle" size={20} color={UI.icone2} />
                </TouchableOpacity>
            )}
        </View>
    );
}

/** Bouton flottant « + Nouveau … », au-dessus de la barre Android. */
export function BoutonAjout({ label, onPress }) {
    const insets = useSafeAreaInsets();
    return (
        <TouchableOpacity
            style={[styles.fab, { bottom: insets.bottom + 16 }]}
            onPress={onPress}
            activeOpacity={0.85}
            accessibilityRole="button"
        >
            <MaterialCommunityIcons name="plus" size={22} color="#fff" />
            <Text style={styles.fabTexte}>{label}</Text>
        </TouchableOpacity>
    );
}

/** Petite étiquette arrondie (zone, statut…). */
export function Pastille({ label, couleur = '#374151', fond = UI.fond, icone }) {
    return (
        <View style={[styles.pastille, { backgroundColor: fond }]}>
            {icone && <MaterialCommunityIcons name={icone} size={13} color={couleur} />}
            <Text style={[styles.pastilleTexte, { color: couleur }]}>{label}</Text>
        </View>
    );
}

/**
 * Carte de liste : icône (ou initiales), titre, lignes d'information,
 * étiquette à droite du titre ou en dessous, contenu libre en bas (children).
 */
export function Carte({
    icone, couleur = UI.vert, surface = UI.vertClair, initiales,
    titre, lignes = [], badge, pastille, onPress, bordure, children,
}) {
    return (
        <TouchableOpacity
            style={[styles.carte, bordure && { borderWidth: 1.5, borderColor: bordure }]}
            onPress={onPress}
            disabled={!onPress}
            activeOpacity={0.75}
        >
            <View style={styles.carteHaut}>
                {initiales ? (
                    <View style={[styles.avatar, { backgroundColor: surface }]}>
                        <Text style={[styles.avatarTexte, { color: couleur }]}>{initiales}</Text>
                    </View>
                ) : (
                    <View style={[styles.icone, { backgroundColor: surface }]}>
                        <MaterialCommunityIcons name={icone} size={24} color={couleur} />
                    </View>
                )}
                <View style={styles.carteCorps}>
                    <View style={styles.titreLigne}>
                        <Text style={styles.titre} numberOfLines={1}>{titre}</Text>
                        {badge}
                    </View>
                    {lignes.filter(Boolean).map((l, i) => (
                        <Text key={i} style={styles.ligne} numberOfLines={2}>{l}</Text>
                    ))}
                    {pastille && <View style={styles.pastilleBas}>{pastille}</View>}
                </View>
                {onPress && !badge && <MaterialCommunityIcons name="chevron-right" size={22} color={UI.icone2} />}
            </View>
            {children}
        </TouchableOpacity>
    );
}

/**
 * Filtres en pastilles défilantes.
 * options : [{ key, label, count, couleur, fond, bordure }]
 */
export function Filtres({ options, valeur, onChange }) {
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.filtres}
        >
            {options.map((o) => {
                const actif = valeur === o.key;
                return (
                    <TouchableOpacity
                        key={o.key || 'tous'}
                        onPress={() => onChange(o.key)}
                        accessibilityState={{ selected: actif }}
                        style={[
                            styles.filtre,
                            actif
                                ? { backgroundColor: UI.vert, borderColor: UI.vert }
                                : { borderColor: o.bordure ?? UI.bordure },
                        ]}
                    >
                        <Text style={[styles.filtreTexte, { color: actif ? '#fff' : o.couleur ?? UI.texte }]}>{o.label}</Text>
                        {o.count !== undefined && (
                            <View style={[styles.filtreCompte, { backgroundColor: actif ? 'rgba(255,255,255,0.22)' : o.fond ?? UI.fond }]}>
                                <Text style={[styles.filtreCompteTexte, { color: actif ? '#fff' : o.couleur ?? UI.texte }]}>{o.count}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                );
            })}
        </ScrollView>
    );
}

/** Bandeau discret « données du téléphone » quand la liste vient du cache. */
export function BandeauCache({ visible }) {
    if (!visible) return null;
    return (
        <View style={styles.cache}>
            <MaterialCommunityIcons name="cloud-off-outline" size={16} color="#92400E" />
            <Text style={styles.cacheTexte}>Hors ligne : dernière liste enregistrée sur le téléphone.</Text>
        </View>
    );
}

export const initialesDe = (nom, prenom) =>
    `${(nom ?? '').trim()[0] ?? ''}${(prenom ?? '').trim()[0] ?? ''}`.toUpperCase() || '?';

const styles = StyleSheet.create({
    enTeteTitre: { fontSize: 18, fontWeight: '700', color: UI.texte },
    enTeteSous: { fontSize: 13, color: UI.texte2, marginTop: 1 },

    recherche: {
        flexDirection: 'row', alignItems: 'center', gap: 8, height: 48,
        marginHorizontal: 16, marginTop: 12, paddingHorizontal: 12,
        backgroundColor: '#fff', borderWidth: 1.5, borderColor: UI.bordure, borderRadius: 12,
    },
    rechercheInput: { flex: 1, fontSize: 15, color: UI.texte, paddingVertical: 0 },

    fab: {
        position: 'absolute', right: 16, height: 52, flexDirection: 'row', alignItems: 'center', gap: 8,
        paddingLeft: 16, paddingRight: 20, borderRadius: 26, backgroundColor: UI.vert,
        elevation: 6, shadowColor: UI.vert, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
    },
    fabTexte: { color: '#fff', fontSize: 15, fontWeight: '700' },

    pastille: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
    pastilleTexte: { fontSize: 12, fontWeight: '700' },

    carte: {
        backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 8, gap: 10,
        elevation: 1, shadowColor: '#111827', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
    },
    carteHaut: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    carteCorps: { flex: 1, minWidth: 0 },
    avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    avatarTexte: { fontSize: 15, fontWeight: '700' },
    icone: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    titreLigne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    titre: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: UI.texte },
    ligne: { fontSize: 13, color: UI.texte2, marginTop: 2 },
    pastilleBas: { marginTop: 6 },

    filtres: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
    filtre: {
        flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12,
        borderRadius: 20, borderWidth: 1.5, backgroundColor: '#fff',
    },
    filtreTexte: { fontSize: 14, fontWeight: '700' },
    filtreCompte: { minWidth: 22, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 10, alignItems: 'center' },
    filtreCompteTexte: { fontSize: 12, fontWeight: '700' },

    cache: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFBEB', paddingHorizontal: 16, paddingVertical: 8 },
    cacheTexte: { flex: 1, fontSize: 12, color: '#92400E' },
});
