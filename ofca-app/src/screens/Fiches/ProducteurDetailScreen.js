import React from 'react';
import { ScrollView, View, Linking } from 'react-native';
import { COLORS } from '../../theme';
import {
    useFiche, FicheState, OfflineNote, FicheHeader, ActionsRapides, Section, Row, ListItem, EmptyLine,
    StatutBadge, fullName, formatDate, formatHa,
} from '../../components/Fiche';
import { initialesDe } from '../../components/ListeUI';

const SEXES = { M: 'Homme', F: 'Femme' };
const CARTES = { CNI: "Carte d'identité", PASSEPORT: 'Passeport', ELECTEUR: "Carte d'électeur", PERMIS: 'Permis de conduire' };
const STATUTS = { nouveau: 'Nouveau', ancien: 'Ancien' };

export default function ProducteurDetailScreen({ route, navigation }) {
    const { id } = route.params;
    const { data: p, loading, error, fromCache, reload } = useFiche(`/producteurs/${id}`);

    const state = <FicheState loading={loading && !p} error={!p && error} onRetry={reload} color={COLORS.producteur} />;
    if (!p) return state;

    // Pré-remplit le producteur (et son village / organisation) dans le formulaire ouvert
    const preselection = {
        producteurId: p.id,
        villageId: p.village_id ?? p.village?.id,
        organisationId: p.organisation_paysanne_id ?? p.organisation?.id,
    };
    const parcelles = p.parcelles ?? [];
    const identifications = p.identifications ?? [];
    const controles = p.controles ?? [];

    return (
        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }}>
            <OfflineNote visible={fromCache} />
            <FicheHeader
                initiales={initialesDe(p.nom, p.prenom)} color="#065F46" surface={COLORS.producteurSurface}
                title={fullName(p)}
                subtitle={[p.code, p.est_actif === false ? 'Producteur inactif' : 'Producteur actif'].filter(Boolean).join(' · ')}
                footer={(
                    <ActionsRapides
                        actions={[
                            {
                                icone: 'phone-outline', label: 'Appeler', disabled: !p.telephone,
                                onPress: () => Linking.openURL(`tel:${p.telephone}`),
                            },
                            {
                                icone: 'map-outline', label: 'Identifier',
                                onPress: () => navigation.navigate('Identifications', preselection),
                            },
                            {
                                icone: 'clipboard-check-outline', label: 'Contrôler',
                                onPress: () => navigation.navigate('NouveauControle', preselection),
                            },
                        ]}
                    />
                )}
            />

            <Section title="Identité">
                <Row icon="identifier" label="Code" value={p.code} />
                <Row icon="gender-male-female" label="Sexe" value={SEXES[p.sexe] ?? p.sexe} />
                <Row
                    icon="phone-outline" label="Téléphone" value={p.telephone}
                    onPress={p.telephone ? () => Linking.openURL(`tel:${p.telephone}`) : undefined}
                />
                <Row icon="card-account-details-outline" label="Pièce d'identité" value={CARTES[p.type_carte] ?? p.type_carte} />
                <Row icon="star-outline" label="Statut" value={STATUTS[p.statut] ?? p.statut} />
                <Row icon="calendar-check-outline" label="Année d'adhésion" value={p.annee_adhesion} />
            </Section>

            <Section title="Rattachement">
                <Row
                    icon="home-city-outline" label="Village" value={p.village?.nom}
                    onPress={p.village ? () => navigation.navigate('VillageDetail', { id: p.village.id }) : undefined}
                />
                <Row
                    icon="office-building" label="Organisation" value={p.organisation?.nom}
                    onPress={p.organisation ? () => navigation.navigate('OrganisationDetail', { id: p.organisation.id }) : undefined}
                />
                <Row icon="vector-square" label="Zone" value={p.zone?.nom} />
                <Row icon="calendar" label="Enregistré le" value={formatDate(p.created_at)} />
            </Section>

            <Section title="Parcelles" count={parcelles.length}>
                {parcelles.length === 0 && <EmptyLine text="Aucune parcelle enregistrée." />}
                {parcelles.map((pa) => (
                    <ListItem
                        key={pa.id}
                        icon="vector-polygon" color={COLORS.identification}
                        title={`Parcelle n°${pa.indice ?? pa.id}`}
                        subtitle={[formatHa(pa.superficie), pa.bio ? 'Bio' : null, pa.approbation_production].filter(Boolean).join(' · ')}
                    />
                ))}
            </Section>

            <Section title="Identifications" count={identifications.length}>
                {identifications.length === 0 && <EmptyLine text="Aucune identification." />}
                {identifications.map((i) => (
                    <ListItem
                        key={i.id}
                        icon="map-search" color={COLORS.identification}
                        title={i.nom_parcelle || i.numero}
                        subtitle={[formatHa(i.superficie), formatDate(i.created_at)].filter(Boolean).join(' · ')}
                        badge={<StatutBadge statut={i.statut} />}
                        onPress={() => navigation.navigate('IdentificationDetail', { id: i.id })}
                    />
                ))}
            </Section>

            <Section title="Contrôles internes" count={controles.length}>
                {controles.length === 0 && <EmptyLine text="Aucun contrôle." />}
                {controles.map((c) => (
                    <ListItem
                        key={c.id}
                        icon="clipboard-check" color={COLORS.controle}
                        title={c.numero}
                        subtitle={[c.culture?.nom, c.campagne, formatDate(c.created_at)].filter(Boolean).join(' · ')}
                        onPress={() => navigation.navigate('ControleDetail', { id: c.id })}
                    />
                ))}
            </Section>
            <View style={{ height: 30 }} />
        </ScrollView>
    );
}
