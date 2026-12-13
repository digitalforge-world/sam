import React from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../theme';
import {
    useFiche, FicheState, FicheHeader, Section, Row, EmptyLine, Badge, SignatureImage,
    fullName, formatDate, formatHa, imageUri,
} from '../../components/Fiche';
import { QUESTIONS_PART_1 } from '../Controles/questionnaire';

export default function ControleDetailScreen({ route, navigation }) {
    const { id } = route.params;
    // noCache : la fiche contient la signature du producteur (image)
    const { data: c, loading, error, reload } = useFiche(`/controles/${id}`, { noCache: true });

    const state = <FicheState loading={loading && !c} error={!c && error} onRetry={reload} color={COLORS.controle} />;
    if (!c) return state;

    const part1 = Array.isArray(c.reponses_part1) ? c.reponses_part1 : null;
    const part2 = Array.isArray(c.reponses_part2) ? c.reponses_part2 : [];
    const autres = Array.isArray(c.autres_cultures) ? c.autres_cultures : [];
    const nonConformes = part1 ? part1.filter((r) => r && !r.conforme).length : 0;
    const mesures = part1
        ? QUESTIONS_PART_1.map((q, i) => ({ q, i, r: part2[i] }))
            .filter(({ i, r }) => !part1[i]?.conforme && r && (r.action || r.responsable || r.besoinSuivi))
        : [];

    return (
        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }}>
            <FicheHeader
                icon="clipboard-check" color={COLORS.controle} surface={COLORS.controleSurface}
                title={`Contrôle ${c.numero}`}
                subtitle={formatDate(c.created_at, true)}
            >
                {part1 && (
                    <View style={{ flexDirection: 'row', marginTop: 6 }}>
                        {nonConformes === 0
                            ? <Badge label="Tous les points conformes" color="#15803D" surface="#F0FDF4" icon="check-circle" />
                            : <Badge label={`${nonConformes} point${nonConformes > 1 ? 's' : ''} non conforme${nonConformes > 1 ? 's' : ''}`} color="#DC2626" surface="#FEF2F2" icon="alert-circle" />}
                    </View>
                )}
            </FicheHeader>

            <Section title="Informations">
                <Row
                    icon="account" label="Producteur" value={fullName(c.producteur)}
                    onPress={c.producteur ? () => navigation.navigate('ProducteurDetail', { id: c.producteur.id }) : undefined}
                />
                <Row icon="home-city-outline" label="Village" value={c.village?.nom} />
                <Row icon="office-building" label="Organisation" value={c.organisation?.nom} />
                <Row icon="vector-polygon" label="Parcelle" value={c.parcelle ? `n°${c.parcelle.indice ?? c.parcelle.id}` : null} />
                <Row icon="sprout-outline" label="Culture à certifier" value={c.culture?.nom} />
                <Row icon="ruler-square" label="Superficie bio" value={formatHa(c.superficie_bio)} />
                <Row icon="calendar-range" label="Campagne" value={c.campagne} />
                <Row icon="account-tie-outline" label="Contrôleur" value={fullName(c.controleur)} />
            </Section>

            {!part1 ? (
                <Section title="Questionnaire">
                    <View style={styles.notice}>
                        <MaterialCommunityIcons name="information-outline" size={18} color="#92400E" />
                        <Text style={styles.noticeText}>
                            Questionnaire non disponible : ce contrôle a été enregistré avant la mise à jour du serveur,
                            qui ne conservait pas encore les réponses.
                        </Text>
                    </View>
                </Section>
            ) : (
                <>
                    <Section title="Partie 1 — Points de contrôle">
                        {QUESTIONS_PART_1.map((q, i) => {
                            const r = part1[i] ?? {};
                            return (
                                <View key={i} style={styles.question}>
                                    <View style={styles.questionHead}>
                                        <Text style={styles.questionNum}>{i + 1}</Text>
                                        <Text style={styles.questionText}>{q}</Text>
                                    </View>
                                    <View style={styles.answer}>
                                        {r.conforme
                                            ? <Badge label="Conforme" color="#15803D" surface="#F0FDF4" icon="check" />
                                            : <Badge label="Non conforme" color="#DC2626" surface="#FEF2F2" icon="close" />}
                                    </View>
                                    {!!r.commentaire && <Text style={styles.comment}>« {r.commentaire} »</Text>}
                                </View>
                            );
                        })}
                    </Section>

                    <Section title="Partie 2 — Mesures correctives" count={mesures.length}>
                        {mesures.length === 0 && <EmptyLine text="Aucune mesure corrective." />}
                        {mesures.map(({ q, i, r }) => (
                            <View key={i} style={styles.question}>
                                <View style={styles.questionHead}>
                                    <Text style={[styles.questionNum, { backgroundColor: '#FEF2F2', color: '#DC2626' }]}>{i + 1}</Text>
                                    <Text style={styles.questionText} numberOfLines={3}>{q}</Text>
                                </View>
                                <Row label="Action" value={r.action} />
                                <Row label="Responsable" value={r.responsable} />
                                <Row label="Délai" value={r.delai && r.delai !== '0' ? `${r.delai} jours` : null} />
                                <Row label="Besoin de suivi" value={r.besoinSuivi ? 'Oui' : 'Non'} />
                            </View>
                        ))}
                    </Section>

                    <Section title="Autres cultures du producteur" count={autres.length}>
                        {autres.length === 0 && <EmptyLine text="Aucune autre culture déclarée." />}
                        {autres.map((a, i) => (
                            <View key={a.id ?? i} style={styles.question}>
                                <Text style={styles.cultureTitle}>
                                    {a.culture_label ?? `Culture #${a.culture_id}`} · {formatHa(a.superficie) ?? '—'}
                                </Text>
                                {(a.commentaires ?? []).map((cm, j) => (
                                    <Text key={j} style={styles.comment}>• {cm}</Text>
                                ))}
                            </View>
                        ))}
                    </Section>
                </>
            )}

            <Section title="Signature du producteur">
                <SignatureImage uri={imageUri(c.signature_producteur)} />
            </Section>
            <View style={{ height: 30 }} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    notice: { flexDirection: 'row', gap: 8, backgroundColor: '#FFFBEB', borderRadius: 10, padding: 10 },
    noticeText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 18 },
    question: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight },
    questionHead: { flexDirection: 'row', gap: 8 },
    questionNum: { width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, fontSize: 11, fontWeight: '800', backgroundColor: COLORS.controleSurface, color: COLORS.controle, overflow: 'hidden' },
    questionText: { flex: 1, fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },
    answer: { flexDirection: 'row', marginTop: 6, marginLeft: 30 },
    comment: { fontSize: 13, color: COLORS.textPrimary, marginTop: 4, marginLeft: 30, fontStyle: 'italic' },
    cultureTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
});
