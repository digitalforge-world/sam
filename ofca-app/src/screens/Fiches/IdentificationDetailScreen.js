import React from 'react';
import { ScrollView, View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../theme';
import {
    useFiche, FicheState, FicheHeader, Section, Row, BoolRow, EmptyLine, StatutBadge, SignatureImage,
    fullName, formatDate, formatHa, imageUri,
} from '../../components/Fiche';
import { polygonAreaHectares, perimeterMeters } from '../../utils/geo';

const PENTES = { WITHOUT: 'Sans pente', LOW: 'Faible', MODERATE: 'Modérée', HIGH: 'Forte' };
const TYPES_CULTURE = { SINGLE: 'Culture unique', MIXED: 'Culture mixte', AGROFORESTRY: 'Agroforesterie' };
const APPROBATIONS = { BIO: 'BIO — Agriculture biologique', OK: 'OK — Conforme', DECLASSIFIED: 'Déclassée' };

const PRATIQUES = [
    ['participation_formations', 'Participation aux formations'],
    ['production_parallele', 'Production parallèle'],
    ['diversite_biologique', 'Diversité biologique encouragée'],
    ['gestion_dechets', 'Gestion de déchets'],
    ['emballage_non_conforme', "Présence d'emballage de produits non conformes"],
    ['rotation_cultures', 'Rotation de cultures'],
    ['isolement_parcelles', 'Isolement des parcelles'],
    ['preparation_sol', 'Préparation du sol'],
    ['fertilisation', 'Fertilisation'],
    ['semences', 'Semences'],
    ['gestion_adventices', 'Gestion des adventices'],
    ['gestion_ravageurs', 'Gestion des ravageurs et phytomaladie'],
    ['recolte', 'Récolte'],
    ['stockage', 'Stockage'],
];

const DATES = [
    ['date_preparation_sol', 'Préparation du sol / labour'],
    ['date_semis', 'Semis'],
    ['date_sarclage_1', '1er sarclage'],
    ['date_sarclage_2', '2e sarclage'],
    ['date_fertilisation', 'Apport fumier / engrais organique'],
    ['date_recolte', 'Récolte'],
];

const ETAPES = {
    SOUMISE: { label: 'Soumise', color: '#6B7280', icon: 'send' },
    RESOUMISE: { label: 'Corrigée et renvoyée', color: '#1D4ED8', icon: 'undo-variant' },
    REJETEE: { label: 'Rejetée', color: '#DC2626', icon: 'close-circle' },
    APPROUVEE: { label: 'Approuvée', color: '#15803D', icon: 'check-circle' },
};

export default function IdentificationDetailScreen({ route, navigation }) {
    const { id } = route.params;
    // noCache : la fiche contient photo et signature (images base64)
    const { data: d, loading, error, reload } = useFiche(`/identifications/${id}`, { noCache: true });

    const state = <FicheState loading={loading && !d} error={!d && error} onRetry={reload} color={COLORS.identification} />;
    if (!d) return state;

    const points = Array.isArray(d.coordonnees_polygon) ? d.coordonnees_polygon : [];
    const arbres = Array.isArray(d.arbres) ? d.arbres : [];
    const historique = Array.isArray(d.historique) ? d.historique : [];
    const validations = Array.isArray(d.validations) ? d.validations : [];
    const photo = imageUri(d.photo_parcelle, 'image/jpeg');

    return (
        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }}>
            <FicheHeader
                icon="map-search" color={COLORS.identification} surface={COLORS.identificationSurface}
                title={d.nom_parcelle || d.numero}
                subtitle={`${d.numero} · campagne ${d.campagne}`}
            >
                <View style={{ flexDirection: 'row', marginTop: 6 }}><StatutBadge statut={d.statut} /></View>
            </FicheHeader>

            {/* ── Statut de validation ── */}
            {d.statut === 'REJETE' && (
                <View style={[styles.banner, styles.bannerRejet]}>
                    <Text style={styles.bannerTitleRejet}>
                        Rejetée{d.valide_le ? ` le ${formatDate(d.valide_le)}` : ''}{d.validateur ? ` par ${fullName(d.validateur)}` : ''}
                    </Text>
                    <Text style={styles.bannerTextRejet}>{d.motif_rejet || 'Aucun motif précisé.'}</Text>
                    <TouchableOpacity
                        style={styles.corrigerBtn}
                        onPress={() => navigation.navigate('Identifications', { identificationId: d.id })}
                    >
                        <MaterialCommunityIcons name="pencil-outline" size={18} color="#fff" />
                        <Text style={styles.corrigerText}>Corriger et renvoyer</Text>
                    </TouchableOpacity>
                </View>
            )}
            {d.statut === 'EN_ATTENTE' && (
                <View style={[styles.banner, styles.bannerAttente]}>
                    <Text style={styles.bannerTitleAttente}>
                        {(d.soumissions ?? 1) > 1
                            ? `Corrigée et renvoyée (${d.soumissions}e envoi) — en attente de validation`
                            : "En attente de validation par l'administrateur"}
                    </Text>
                </View>
            )}
            {d.statut === 'APPROUVE' && (
                <View style={[styles.banner, styles.bannerOk]}>
                    <Text style={styles.bannerTitleOk}>
                        Approuvée{d.valide_le ? ` le ${formatDate(d.valide_le)}` : ''}{d.validateur ? ` par ${fullName(d.validateur)}` : ''}
                    </Text>
                    {!!d.approbation && <Text style={styles.bannerTextOk}>{APPROBATIONS[d.approbation] ?? d.approbation}</Text>}
                </View>
            )}

            <Section title="Suivi de validation" count={validations.length}>
                {validations.length === 0 && <EmptyLine text="Aucun historique." />}
                {validations.map((v) => {
                    const e = ETAPES[v.action] ?? { label: v.action, color: '#6B7280', icon: 'circle-small' };
                    return (
                        <View key={v.id} style={styles.step}>
                            <MaterialCommunityIcons name={e.icon} size={20} color={e.color} />
                            <View style={{ flex: 1 }}>
                                <Text style={[styles.stepTitle, { color: e.color }]}>{e.label}</Text>
                                <Text style={styles.stepMeta}>{formatDate(v.created_at, true)} · {fullName(v.user) ?? '—'}</Text>
                                {!!v.motif && <Text style={styles.stepMotif}>« {v.motif} »</Text>}
                            </View>
                        </View>
                    );
                })}
            </Section>

            <Section title="Parcelle">
                <Row icon="ruler-square" label="Superficie" value={formatHa(d.superficie)} />
                <Row icon="map-marker-multiple-outline" label="Points GPS" value={points.length || null} />
                {points.length >= 3 && (
                    <Row icon="vector-polyline" label="Périmètre" value={`${Math.round(perimeterMeters(points))} m`} />
                )}
                {points.length >= 3 && Math.abs(polygonAreaHectares(points) - Number(d.superficie || 0)) > 0.0001 && (
                    <Row icon="calculator-variant-outline" label="Superficie du tracé" value={formatHa(polygonAreaHectares(points))} />
                )}
                <Row icon="sprout-outline" label="Culture à certifier" value={d.culture?.nom} />
                <Row icon="terrain" label="Niveau de pente" value={PENTES[d.niveau_pente] ?? d.niveau_pente} />
                <Row icon="sprout" label="Type de culture" value={TYPES_CULTURE[d.type_culture] ?? d.type_culture} />
                <Row icon="calendar" label="Identifiée le" value={formatDate(d.created_at, true)} />
            </Section>

            <Section title="Producteur">
                <Row
                    icon="account" label="Producteur" value={fullName(d.producteur)}
                    onPress={d.producteur ? () => navigation.navigate('ProducteurDetail', { id: d.producteur.id }) : undefined}
                />
                <Row icon="star-outline" label="Statut" value={d.statut_producteur} />
                <Row icon="home-city-outline" label="Village" value={d.village_ref?.nom ?? d.village} />
                <Row icon="office-building" label="Organisation" value={d.organisation_ref?.nom ?? d.organisation_paysanne} />
                <Row icon="account-voice" label="Rencontre avec" value={d.rencontre_avec} />
            </Section>

            <Section title="Environnement">
                <BoolRow label="Cours d'eau" value={!!d.a_cours_eau} />
                <BoolRow label="Maisons environnantes" value={!!d.maisons_environnantes} />
                <Row label="Cultures à proximité" value={d.cultures_proximite} />
            </Section>

            <Section title="Pratiques">
                {PRATIQUES.map(([key, label]) => <BoolRow key={key} label={label} value={!!d[key]} />)}
            </Section>

            <Section title="Dates des opérations">
                {DATES.map(([key, label]) => <Row key={key} label={label} value={formatDate(d[key])} />)}
            </Section>

            <Section title="Arbres" count={arbres.length}>
                {arbres.length === 0 && <EmptyLine text="Aucun arbre déclaré." />}
                {arbres.map((a, i) => <Row key={i} icon="tree-outline" label={a.nom} value={a.nombre} />)}
            </Section>

            <Section title="Historique des cultures" count={historique.length}>
                {historique.length === 0 && <EmptyLine text="Aucun historique." />}
                {historique.map((h, i) => (
                    <Row
                        key={h.id ?? i}
                        icon="history"
                        label={String(h.annee ?? '')}
                        value={[h.cropLabel ?? h.crop, ...(h.chemicals ?? [])].filter(Boolean).join(' · ')}
                    />
                ))}
            </Section>

            {!!d.commentaire && (
                <Section title="Commentaire du contrôleur">
                    <Text style={styles.commentaire}>{d.commentaire}</Text>
                </Section>
            )}

            <Section title="Photo de la parcelle">
                {photo
                    ? <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" />
                    : <EmptyLine text="Aucune photo." />}
            </Section>

            <Section title="Signature du producteur">
                <SignatureImage uri={imageUri(d.signature_producteur)} />
            </Section>
            <View style={{ height: 30 }} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    banner: { marginHorizontal: 12, marginBottom: 12, borderRadius: 16, padding: 14, borderWidth: 1 },
    bannerRejet: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
    bannerTitleRejet: { fontSize: 14, fontWeight: '800', color: '#991B1B' },
    bannerTextRejet: { fontSize: 15, color: '#7F1D1D', marginTop: 6, lineHeight: 21 },
    bannerAttente: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
    bannerTitleAttente: { fontSize: 14, fontWeight: '700', color: '#92400E' },
    bannerOk: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
    bannerTitleOk: { fontSize: 14, fontWeight: '800', color: '#166534' },
    bannerTextOk: { fontSize: 13, color: '#15803D', marginTop: 4 },
    corrigerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#DC2626', borderRadius: 10, paddingVertical: 11, marginTop: 12 },
    corrigerText: { color: '#fff', fontWeight: '800', fontSize: 14 },
    step: { flexDirection: 'row', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight },
    stepTitle: { fontSize: 14, fontWeight: '800' },
    stepMeta: { fontSize: 12, color: COLORS.textTertiary, marginTop: 1 },
    stepMotif: { fontSize: 13, color: COLORS.textPrimary, marginTop: 4, fontStyle: 'italic' },
    commentaire: { fontSize: 14, color: COLORS.textPrimary, lineHeight: 20 },
    photo: { width: '100%', height: 220, borderRadius: 12, marginTop: 4 },
});
