import React from 'react';
import { ScrollView, View } from 'react-native';
import { COLORS } from '../../theme';
import {
    useFiche, FicheState, OfflineNote, FicheHeader, Section, Row, ListItem, EmptyLine, fullName, formatDate,
} from '../../components/Fiche';

const SEXES = { M: 'Homme', F: 'Femme' };

export default function OrganisationDetailScreen({ route, navigation }) {
    const { id } = route.params;
    const { data: o, loading, error, fromCache, reload } = useFiche(`/organisations/${id}`);

    const state = <FicheState loading={loading && !o} error={!o && error} onRetry={reload} color={COLORS.organisation} />;
    if (!o) return state;

    const producteurs = o.producteurs ?? [];

    return (
        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }}>
            <OfflineNote visible={fromCache} />
            <FicheHeader
                icon="office-building" color={COLORS.organisation} surface={COLORS.organisationSurface}
                title={o.nom}
                subtitle={o.village?.nom ? `Village : ${o.village.nom}` : null}
            />

            <Section title="Informations">
                <Row icon="home-city-outline" label="Village" value={o.village?.nom} />
                <Row icon="vector-square" label="Zone" value={o.zone?.nom} />
                <Row icon="account-tie-outline" label="Enregistrée par" value={fullName(o.controleur)} />
                <Row icon="calendar" label="Enregistrée le" value={formatDate(o.created_at)} />
                <Row icon="account-group-outline" label="Producteurs membres" value={o.producteurs_total ?? producteurs.length} />
            </Section>

            <Section title="Mes producteurs membres" count={producteurs.length}>
                {producteurs.length === 0 && <EmptyLine text="Aucun producteur suivi par vous dans cette organisation." />}
                {producteurs.map((p) => (
                    <ListItem
                        key={p.id}
                        icon="account" color={COLORS.producteur}
                        title={fullName(p)}
                        subtitle={[p.code, SEXES[p.sexe], p.telephone].filter(Boolean).join(' · ')}
                        onPress={() => navigation.navigate('ProducteurDetail', { id: p.id })}
                    />
                ))}
            </Section>
            <View style={{ height: 30 }} />
        </ScrollView>
    );
}
