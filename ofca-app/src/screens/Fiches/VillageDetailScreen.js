import React from 'react';
import { ScrollView, View } from 'react-native';
import { COLORS } from '../../theme';
import {
    useFiche, FicheState, OfflineNote, FicheHeader, Section, Row, ListItem, EmptyLine, fullName,
} from '../../components/Fiche';

export default function VillageDetailScreen({ route, navigation }) {
    const { id } = route.params;
    const { data: v, loading, error, fromCache, reload } = useFiche(`/villages/${id}`);

    const state = <FicheState loading={loading && !v} error={!v && error} onRetry={reload} color={COLORS.village} />;
    if (!v) return state;

    const producteurs = v.producteurs ?? [];
    const organisations = v.organisations ?? [];

    return (
        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }}>
            <OfflineNote visible={fromCache} />
            <FicheHeader
                icon="home-city-outline" color={COLORS.village} surface={COLORS.villageSurface}
                title={v.nom}
                subtitle={[v.canton?.nom, v.prefecture?.nom].filter(Boolean).join(' · ') || null}
            />

            <Section title="Localisation">
                <Row icon="map-outline" label="Région" value={v.region?.nom} />
                <Row icon="map-legend" label="Préfecture" value={v.prefecture?.nom} />
                <Row icon="city-variant-outline" label="Commune" value={v.commune?.nom} />
                <Row icon="map-marker-radius-outline" label="Canton" value={v.canton?.nom} />
                <Row icon="vector-square" label="Zone" value={v.zone} />
            </Section>

            <Section title="Organisations paysannes" count={organisations.length}>
                {organisations.length === 0 && <EmptyLine text="Aucune organisation dans ce village." />}
                {organisations.map((o) => (
                    <ListItem
                        key={o.id}
                        icon="office-building" color={COLORS.organisation}
                        title={o.nom}
                        onPress={() => navigation.navigate('OrganisationDetail', { id: o.id })}
                    />
                ))}
            </Section>

            <Section title="Mes producteurs" count={producteurs.length}>
                {v.producteurs_total > producteurs.length && (
                    <EmptyLine text={`${v.producteurs_total} producteurs au total dans le village, dont ${producteurs.length} suivis par vous.`} />
                )}
                {producteurs.length === 0 && <EmptyLine text="Aucun producteur suivi par vous dans ce village." />}
                {producteurs.map((p) => (
                    <ListItem
                        key={p.id}
                        icon="account" color={COLORS.producteur}
                        title={fullName(p)}
                        subtitle={[p.code, p.telephone].filter(Boolean).join(' · ')}
                        onPress={() => navigation.navigate('ProducteurDetail', { id: p.id })}
                    />
                ))}
            </Section>
            <View style={{ height: 30 }} />
        </ScrollView>
    );
}
