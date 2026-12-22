import React, { useState, useCallback, useRef, useEffect } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    ScrollView, Alert, ActivityIndicator, Switch, Modal, Image
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import SignatureScreen from 'react-native-signature-canvas';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient, { addToQueue } from '../../api/client';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../theme';
import LoadingScreen from '../../components/LoadingScreen';
import ParcelMapModal, { ensureGpsReady } from '../../components/ParcelMapModal';
import { polygonAreaHectares } from '../../utils/geo';

// ─────────────────────────────────────────────────────────────
// OFFLINE TILES
// ─────────────────────────────────────────────────────────────
const TILES_DIR = FileSystem.documentDirectory + 'osm_tiles/';
const latLonToTile = (lat, lon, z) => ({
    x: Math.floor(((lon + 180) / 360) * Math.pow(2, z)),
    y: Math.floor(((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * Math.pow(2, z)),
});
const downloadTilesForArea = async (coords, onProgress) => {
    if (!coords || coords.length < 3) return;
    const lats = coords.map(c => c.latitude), lons = coords.map(c => c.longitude);
    const bounds = { north: Math.max(...lats) + 0.01, south: Math.min(...lats) - 0.01, east: Math.max(...lons) + 0.01, west: Math.min(...lons) - 0.01 };
    let allTiles = [];
    for (let z = 14; z <= 17; z++) {
        const tl = latLonToTile(bounds.north, bounds.west, z), br = latLonToTile(bounds.south, bounds.east, z);
        for (let x = tl.x; x <= br.x; x++) for (let y = tl.y; y <= br.y; y++) allTiles.push({ x, y, z });
    }
    let done = 0;
    for (const t of allTiles) {
        const dir = `${TILES_DIR}${t.z}/${t.x}/`, file = `${dir}${t.y}.png`;
        if (!(await FileSystem.getInfoAsync(file)).exists) {
            await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => { });
            await FileSystem.downloadAsync(`https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`, file, { headers: { 'User-Agent': 'ParcelleMobileApp/1.0' } }).catch(() => { });
        }
        onProgress && onProgress(Math.round((++done / allTiles.length) * 100));
    }
};
const tilesExist = async () => (await FileSystem.getInfoAsync(TILES_DIR)).exists;

// ─────────────────────────────────────────────────────────────
// DateInput
// ─────────────────────────────────────────────────────────────
const DateInput = ({ label, value, onPress }) => (
    <View style={styles.floatingInputContainer}>
        <View style={styles.floatingLabelContainer}>
            <Text style={styles.floatingLabel}>{label}</Text>
        </View>
        <TouchableOpacity style={styles.floatingInputRow} onPress={onPress}>
            <Text style={[styles.floatingInputValue, !value && { color: COLORS.textDisabled }]}>
                {value || 'Sélectionnez une date'}
            </Text>
            <MaterialCommunityIcons name="calendar-month-outline" size={22} color={COLORS.textDisabled} />
        </TouchableOpacity>
    </View>
);

// ─────────────────────────────────────────────────────────────
// Pré-remplissage (mode correction d'une identification rejetée)
// ─────────────────────────────────────────────────────────────
const toStr = (v) => (v === null || v === undefined ? '' : String(v));
const toDay = (v) => (v ? String(v).slice(0, 10) : ''); // "2026-03-01" ou "2026-03-01T00:00:00Z"
const toImage = (v, mime) => {
    if (!v) return null;
    return v.startsWith('data:') || v.startsWith('http') ? v : `data:${mime};base64,${v}`;
};

// ─────────────────────────────────────────────────────────────
// MAIN SCREEN
// route.params.identificationId → corriger une identification rejetée puis la renvoyer
// ─────────────────────────────────────────────────────────────
export default function IdentificationsScreen({ navigation, route }) {
    const editId = route?.params?.identificationId ?? null;
    const [loadingEdit, setLoadingEdit] = useState(!!editId);
    const [editInfo, setEditInfo] = useState(null); // { numero, motif, rejeteLe, producteur }
    const originalMedia = useRef({ photo: null, signature: null });

    const [villages, setVillages] = useState([]);
    const [organisations, setOrganisations] = useState([]);
    const [producteurs, setProducteurs] = useState([]);
    const [cultures, setCultures] = useState([]);
    const [loadingData, setLoadingData] = useState(true);

    // Pré-remplissage depuis la fiche producteur (bouton « Identifier »)
    const [selectedVillage, setSelectedVillage] = useState(route?.params?.villageId != null ? String(route.params.villageId) : '');
    const [selectedOrganisation, setSelectedOrganisation] = useState(route?.params?.organisationId != null ? String(route.params.organisationId) : '');
    const [selectedProducteur, setSelectedProducteur] = useState(route?.params?.producteurId != null ? String(route.params.producteurId) : '');
    const [selectedCulture, setSelectedCulture] = useState('');
    const [statutProducteur, setStatutProducteur] = useState('');
    const [nomParcelle, setNomParcelle] = useState('');
    const [superficie, setSuperficie] = useState('');

    const [participationFormations, setParticipationFormations] = useState(false);
    const [productionParallele, setProductionParallele] = useState(false);
    const [diversiteBiologique, setDiversiteBiologique] = useState(false);
    const [gestionDechets, setGestionDechets] = useState(false);
    const [emballageNonConforme, setEmballageNonConforme] = useState(false);
    const [rotationCultures, setRotationCultures] = useState(false);
    const [isolementParcelles, setIsolementParcelles] = useState(false);
    const [preparationSol, setPreparationSol] = useState(false);
    const [fertilisation, setFertilisation] = useState(false);
    const [semences, setSemences] = useState(false);
    const [gestionAdventices, setGestionAdventices] = useState(false);
    const [gestionRavageurs, setGestionRavageurs] = useState(false);
    const [recolte, setRecolte] = useState(false);
    const [stockage, setStockage] = useState(false);

    const [commentaire, setCommentaire] = useState('');
    const [datePrepSol, setDatePrepSol] = useState('');
    const [dateSemis, setDateSemis] = useState('');
    const [dateSarclage1, setDateSarclage1] = useState('');
    const [dateSarclage2, setDateSarclage2] = useState('');
    const [dateFertilisation, setDateFertilisation] = useState('');
    const [dateRecolte, setDateRecolte] = useState('');
    const [dateTif, setDateTif] = useState('');
    const [produitTif, setProduitTif] = useState('');
    const [showPicker, setShowPicker] = useState(false);
    const [pickerField, setPickerField] = useState('');

    const [arbres, setArbres] = useState([]);
    const [currentArbreNom, setCurrentArbreNom] = useState('');
    const [currentArbreNombre, setCurrentArbreNombre] = useState('');
    const [showArbreModal, setShowArbreModal] = useState(false);

    const [niveauPente, setNiveauPente] = useState('');
    const [typeCulture, setTypeCulture] = useState('');
    const [coursEau, setCoursEau] = useState(false);
    const [maisons, setMaisons] = useState(false);
    const [culturesProximite, setCulturesProximite] = useState('');
    const [rencontreAvec, setRencontreAvec] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [photoURI, setPhotoURI] = useState(null);
    const [signatureURI, setSignatureURI] = useState(null);
    const [signatureVisible, setSignatureVisible] = useState(false);
    const refSignature = useRef();

    const [mapVisible, setMapVisible] = useState(false);
    const [coordonnees, setCoordonnees] = useState(null);

    const [offlineReady, setOfflineReady] = useState(false);
    const [downloadingTiles, setDownloadingTiles] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);

    const [historique, setHistorique] = useState([]);
    const [showHistModal, setShowHistModal] = useState(false);
    const [histAnnee, setHistAnnee] = useState('');
    const [histCrop, setHistCrop] = useState('');
    const [histCropsLabel, setHistCropsLabel] = useState('');
    const [histChemicals, setHistChemicals] = useState({ herbicides: false, engrais: false });
    const [showChemModal, setShowChemModal] = useState(false);

    useFocusEffect(useCallback(() => {
        loadDependencies();
        tilesExist().then(setOfflineReady);
        recoverOldData();
    }, []));

    // ── Mode correction : charger l'identification rejetée et pré-remplir le formulaire ──
    useEffect(() => {
        if (!editId) return;
        navigation.setOptions({ title: "Corriger l'identification" });
        let annule = false;
        (async () => {
            try {
                // noCache : la fiche contient photo et signature en base64
                const { data: d } = await apiClient.get(`/identifications/${editId}`, { noCache: true });
                if (annule) return;
                if (d.statut !== 'REJETE') {
                    Alert.alert('Non modifiable',
                        d.statut === 'APPROUVE'
                            ? 'Cette identification a déjà été approuvée.'
                            : 'Cette identification a déjà été renvoyée : elle est en attente de validation.',
                        [{ text: 'OK', onPress: () => navigation.goBack() }]);
                    return;
                }
                setSelectedVillage(toStr(d.village_id));
                setSelectedOrganisation(toStr(d.organisation_id));
                setSelectedProducteur(toStr(d.producteur_id));
                setSelectedCulture(toStr(d.culture_id));
                setStatutProducteur(toStr(d.statut_producteur));
                setNomParcelle(toStr(d.nom_parcelle));
                setSuperficie(d.superficie != null ? Number(d.superficie).toFixed(4) : '');

                setParticipationFormations(!!d.participation_formations);
                setProductionParallele(!!d.production_parallele);
                setDiversiteBiologique(!!d.diversite_biologique);
                setGestionDechets(!!d.gestion_dechets);
                setEmballageNonConforme(!!d.emballage_non_conforme);
                setRotationCultures(!!d.rotation_cultures);
                setIsolementParcelles(!!d.isolement_parcelles);
                setPreparationSol(!!d.preparation_sol);
                setFertilisation(!!d.fertilisation);
                setSemences(!!d.semences);
                setGestionAdventices(!!d.gestion_adventices);
                setGestionRavageurs(!!d.gestion_ravageurs);
                setRecolte(!!d.recolte);
                setStockage(!!d.stockage);

                setCommentaire(toStr(d.commentaire));
                setDatePrepSol(toDay(d.date_preparation_sol));
                setDateSemis(toDay(d.date_semis));
                setDateSarclage1(toDay(d.date_sarclage_1));
                setDateSarclage2(toDay(d.date_sarclage_2));
                setDateFertilisation(toDay(d.date_fertilisation));
                setDateRecolte(toDay(d.date_recolte));

                setArbres(Array.isArray(d.arbres) ? d.arbres : []);
                setNiveauPente(toStr(d.niveau_pente));
                setTypeCulture(toStr(d.type_culture));
                setCoursEau(!!d.a_cours_eau);
                setMaisons(!!d.maisons_environnantes);
                setCulturesProximite(toStr(d.cultures_proximite));
                setRencontreAvec(toStr(d.rencontre_avec));
                setHistorique(Array.isArray(d.historique) ? d.historique : []);
                setCoordonnees(Array.isArray(d.coordonnees_polygon) && d.coordonnees_polygon.length ? d.coordonnees_polygon : null);

                const photo = toImage(d.photo_parcelle, 'image/jpeg');
                const signature = toImage(d.signature_producteur, 'image/png');
                originalMedia.current = { photo, signature };
                setPhotoURI(photo);
                setSignatureURI(signature);

                setEditInfo({
                    numero: d.numero,
                    motif: d.motif_rejet,
                    rejeteLe: d.valide_le,
                    producteur: d.producteur,
                });
            } catch (e) {
                if (annule) return;
                Alert.alert('Connexion nécessaire',
                    e.response?.data?.message || "Impossible de charger l'identification à corriger. Vérifiez votre connexion internet.",
                    [{ text: 'OK', onPress: () => navigation.goBack() }]);
            } finally {
                if (!annule) setLoadingEdit(false);
            }
        })();
        return () => { annule = true; };
    }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

    const recoverOldData = async () => {
        try {
            const PARCELLES_KEY = 'parcelles_saved';
            const raw = await AsyncStorage.getItem(PARCELLES_KEY);
            if (raw) {
                const oldData = JSON.parse(raw);
                if (oldData.length > 0) {
                    for (const item of oldData) {
                        const label = `Récupéré: ${item.nom || 'Sans nom'}`;
                        await addToQueue('POST', '/identifications', item.payload, label);
                    }
                    await AsyncStorage.removeItem(PARCELLES_KEY);
                    Alert.alert('📦 Récupération', 'D\'anciennes données ont été déplacées vers la file de synchronisation.');
                }
            }
        } catch (e) { console.log('Recovery error:', e); }
    };

    const loadDependencies = async () => {
        setLoadingData(true);
        try {
            const [villRes, orgRes, prodRes, cultRes] = await Promise.all([
                apiClient.get('/villages'),
                apiClient.get('/organisations'),
                apiClient.get('/producteurs'),
                apiClient.get('/cultures'),
            ]);
            setVillages(villRes.data.data ?? villRes.data);
            setOrganisations(orgRes.data.data ?? orgRes.data);
            setProducteurs(prodRes.data.data ?? prodRes.data);
            setCultures(cultRes.data.data ?? cultRes.data);
        } catch {
            Alert.alert('Erreur', 'Impossible de charger les dépendances.');
        } finally {
            setLoadingData(false);
        }
    };

    const takePhoto = async () => {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') { Alert.alert('Permission', 'La caméra est nécessaire.'); return; }
        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true, aspect: [4, 3], quality: 0.7,
            base64: true,
        });
        if (!result.canceled) {
            setPhotoURI('data:image/jpeg;base64,' + result.assets[0].base64);
        }
    };

    const handleSignature = (sig) => { setSignatureURI(sig); setSignatureVisible(false); };
    const clearSignature = () => { refSignature.current?.clearSignature(); setSignatureURI(null); };

    // ── Carte (levé GPS : voir components/ParcelMapModal) ─────
    const openMap = async () => {
        if (await ensureGpsReady()) setMapVisible(true);
    };

    const handleMapValidate = (points) => {
        setCoordonnees(points);
        setSuperficie(polygonAreaHectares(points).toFixed(4));
        setMapVisible(false);
        Alert.alert('📴 Cartes hors ligne', 'Télécharger les cartes de cette zone ?', [
            { text: 'Non merci' },
            { text: 'Télécharger', onPress: () => handleDownloadTiles(points) },
        ]);
    };

    const handleDownloadTiles = async (coords) => {
        setDownloadingTiles(true); setDownloadProgress(0);
        try {
            await downloadTilesForArea(coords, setDownloadProgress);
            setOfflineReady(true);
            Alert.alert('✅ Terminé', 'Cartes disponibles hors ligne.');
        } catch { Alert.alert('Erreur', 'Téléchargement échoué.'); }
        finally { setDownloadingTiles(false); }
    };

    const handleAddArbre = () => {
        if (!currentArbreNom.trim() || !currentArbreNombre.trim()) return;
        setArbres(prev => [...prev, { nom: currentArbreNom, nombre: parseInt(currentArbreNombre, 10) }]);
        setCurrentArbreNom(''); setCurrentArbreNombre('');
        setShowArbreModal(false);
    };

    const handleAddHistorique = () => {
        if (!histAnnee.trim() || !histCrop) {
            Alert.alert('Erreur', 'Veuillez saisir l\'année et la culture.');
            return;
        }
        const chems = [];
        if (histChemicals.herbicides) chems.push('Herbicides');
        if (histChemicals.engrais) chems.push('Engrais chimique');
        const newEntry = {
            id: Date.now().toString(),
            annee: histAnnee,
            crop: histCrop,
            cropLabel: histCropsLabel,
            chemicals: chems
        };
        setHistorique(prev => [...prev, newEntry]);
        setHistAnnee('');
        setHistCrop('');
        setHistCropsLabel('');
        setHistChemicals({ herbicides: false, engrais: false });
        setShowHistModal(false);
    };

    const removeHistorique = (id) => {
        setHistorique(prev => prev.filter(h => h.id !== id));
    };

    const onPickerChange = (event, selectedDate) => {
        setShowPicker(false);
        if (selectedDate) {
            const currentDate = selectedDate.toISOString().split('T')[0];
            switch (pickerField) {
                case 'datePrepSol': setDatePrepSol(currentDate); break;
                case 'dateSemis': setDateSemis(currentDate); break;
                case 'dateSarclage1': setDateSarclage1(currentDate); break;
                case 'dateSarclage2': setDateSarclage2(currentDate); break;
                case 'dateFertilisation': setDateFertilisation(currentDate); break;
                case 'dateTif': setDateTif(currentDate); break;
                case 'dateRecolte': setDateRecolte(currentDate); break;
            }
        }
    };

    const openPicker = (field) => {
        setPickerField(field);
        setShowPicker(true);
    };

    const getPickerDate = () => {
        let val = '';
        switch (pickerField) {
            case 'datePrepSol': val = datePrepSol; break;
            case 'dateSemis': val = dateSemis; break;
            case 'dateSarclage1': val = dateSarclage1; break;
            case 'dateSarclage2': val = dateSarclage2; break;
            case 'dateFertilisation': val = dateFertilisation; break;
            case 'dateTif': val = dateTif; break;
            case 'dateRecolte': val = dateRecolte; break;
        }
        return val ? new Date(val) : new Date();
    };

    // ── SUBMIT ────────────────────────────────────────────────
    const handleSubmit = async () => {
        if (!selectedProducteur) {
            Alert.alert('Champ obligatoire', 'Veuillez sélectionner un producteur.');
            return;
        }
        const nomFinal = nomParcelle.trim() ||
            `Parcelle_${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}`;
        const superficieFinal = superficie ? parseFloat(superficie) : 0;

        setSubmitting(true);
        const payload = {
            village_id: selectedVillage || null,
            organisation_id: selectedOrganisation || null,
            producteur_id: selectedProducteur,
            culture_id: selectedCulture || null,
            statut_producteur: statutProducteur,
            nom_parcelle: nomFinal,
            superficie: superficieFinal,
            participation_formations: participationFormations,
            production_parallele: productionParallele,
            diversite_biologique: diversiteBiologique,
            gestion_dechets: gestionDechets,
            emballage_non_conforme: emballageNonConforme,
            rotation_cultures: rotationCultures,
            isolement_parcelles: isolementParcelles,
            preparation_sol: preparationSol,
            fertilisation,
            semences,
            gestion_adventices: gestionAdventices,
            gestion_ravageurs: gestionRavageurs,
            recolte,
            stockage,
            commentaire,
            date_preparation_sol: datePrepSol || null,
            date_semis: dateSemis || null,
            date_sarclage_1: dateSarclage1 || null,
            date_sarclage_2: dateSarclage2 || null,
            date_fertilisation: dateFertilisation || null,
            date_tif: dateTif || null,
            produit_tif: produitTif || null,
            date_recolte: dateRecolte || null,
            arbres,
            niveau_pente: niveauPente,
            type_culture: typeCulture,
            a_cours_eau: coursEau,
            maisons_environnantes: maisons,
            cultures_proximite: culturesProximite,
            rencontre_avec: rencontreAvec,
            photo_parcelle: photoURI,
            signature_producteur: signatureURI,
            coordonnees_polygon: coordonnees,
            historique: historique,
        };

        if (editId) {
            await submitCorrection(payload, nomFinal);
            return;
        }

        try {
            const res = await apiClient.post('/identifications', payload);
            if (res.data?.offline || res.data?.queued) {
                Alert.alert('📴 Mis en attente',
                    `"${nomFinal}" a été ajouté à la file de synchronisation (pas de connexion internet).`,
                    [{ text: 'OK', onPress: () => navigation.goBack() }]);
            } else {
                Alert.alert('Succès ✅', 'Identification enregistrée !');
                navigation.goBack();
            }
        } catch (apiError) {
            const errorMsg = apiError.response?.data?.message || 'Erreur réseau/serveur';
            const label = `Identification: ${nomFinal}`;
            await addToQueue('POST', '/identifications', payload, label);
            Alert.alert('⚠️ Erreur d\'envoi direct',
                `Enregistré localement suite à une erreur: ${errorMsg}. \n\nVeuillez synchroniser depuis l'écran Accueil > Sync.`,
                [{ text: 'Compris', onPress: () => navigation.goBack() }]);
        } finally { setSubmitting(false); }
    };

    // ── Renvoi d'une identification corrigée (PUT) ────────────
    const submitCorrection = async (payload, nomFinal) => {
        // Photo / signature inchangées : inutile de renvoyer des Mo de base64, le serveur les conserve
        const body = { ...payload };
        if (photoURI === originalMedia.current.photo) delete body.photo_parcelle;
        if (signatureURI === originalMedia.current.signature) delete body.signature_producteur;

        const url = `/identifications/${editId}`;
        const label = `Correction : ${nomFinal}`;
        try {
            const res = await apiClient.put(url, body, { queueLabel: label });
            if (res.data?.offline || res.data?.queued) {
                Alert.alert('📴 Mis en attente',
                    `La correction de "${nomFinal}" sera renvoyée à la prochaine synchronisation.`,
                    [{ text: 'OK', onPress: () => navigation.goBack() }]);
            } else {
                Alert.alert('Renvoyée ✅', "L'identification corrigée a été renvoyée pour validation.",
                    [{ text: 'OK', onPress: () => navigation.goBack() }]);
            }
        } catch (apiError) {
            if (apiError.response) {
                // Le serveur a répondu (déjà renvoyée, données invalides…) : réessayer plus tard ne servirait à rien
                const data = apiError.response.data || {};
                const details = data.errors ? '\n\n' + Object.values(data.errors).flat().join('\n') : '';
                Alert.alert('Correction refusée', (data.message || 'Erreur du serveur.') + details);
            } else {
                await addToQueue('PUT', url, body, label);
                Alert.alert('📴 Mis en attente',
                    `Connexion impossible : la correction de "${nomFinal}" sera renvoyée à la prochaine synchronisation (Accueil > Sync).`,
                    [{ text: 'OK', onPress: () => navigation.goBack() }]);
            }
        } finally { setSubmitting(false); }
    };

    if (loadingData || loadingEdit) {
        return <LoadingScreen message={loadingEdit ? "Chargement de l'identification à corriger..." : 'Initialisation du formulaire GPS...'} />;
    }

    // En correction, le producteur d'origine doit rester sélectionnable même s'il n'est plus dans la liste
    const editProd = editInfo?.producteur;
    const producteursOptions = editProd && !producteurs.some(p => String(p.id) === String(editProd.id))
        ? [...producteurs, editProd]
        : producteurs;

    const renderToggle = (label, value, onValueChange) => (
        <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>{label}</Text>
            <Switch
                trackColor={{ false: COLORS.border, true: COLORS.identification }}
                thumbColor="#fff"
                onValueChange={onValueChange}
                value={value}
            />
        </View>
    );

    const renderPicker = (label, value, onChange, items, labelKey = 'label', valueKey = 'value') => (
        <View style={styles.floatingInputContainer}>
            <View style={styles.floatingLabelContainer}>
                <Text style={styles.floatingLabel}>{label}</Text>
            </View>
            <View style={[styles.floatingInputRow, { paddingHorizontal: 0 }]}>
                <Picker selectedValue={value} onValueChange={onChange} style={styles.picker}>
                    <Picker.Item label={`-- Sélectionner --`} value="" color={COLORS.textDisabled} />
                    {items.map((item, i) => (
                        <Picker.Item key={i} label={item[labelKey] ?? item} value={(item[valueKey] ?? item).toString()} />
                    ))}
                </Picker>
            </View>
        </View>
    );

    return (
        <View style={styles.container}>
            <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>

                {editId && editInfo && (
                    <View style={styles.rejetBanner}>
                        <View style={styles.rejetHeader}>
                            <MaterialCommunityIcons name="alert-circle" size={20} color="#DC2626" />
                            <Text style={styles.rejetTitle}>
                                Rejetée par l'administrateur{editInfo.rejeteLe ? ` le ${new Date(editInfo.rejeteLe).toLocaleDateString('fr-FR')}` : ''}
                            </Text>
                        </View>
                        <Text style={styles.rejetMotif}>{editInfo.motif || 'Aucun motif précisé.'}</Text>
                        <Text style={styles.rejetHint}>
                            Corrigez les points signalés puis touchez « Renvoyer pour validation » en bas du formulaire.
                        </Text>
                    </View>
                )}

                <View style={styles.card}>
                    {renderPicker('Village', selectedVillage, setSelectedVillage, villages, 'nom', 'id')}
                    {renderPicker('Organisation paysanne', selectedOrganisation, setSelectedOrganisation, organisations, 'nom', 'id')}
                    {renderPicker('Producteur *', selectedProducteur, setSelectedProducteur,
                        producteursOptions.map(p => ({ label: `${p.nom} ${p.prenom}`, value: p.id })), 'label', 'value')}

                    <View style={styles.floatingInputContainer}>
                        <View style={styles.floatingLabelContainer}>
                            <Text style={styles.floatingLabel}>Nom de la parcelle (optionnel)</Text>
                        </View>
                        <View style={styles.floatingInputRow}>
                            <TextInput
                                style={styles.floatingInputValue}
                                value={nomParcelle}
                                onChangeText={setNomParcelle}
                                placeholder=""
                                placeholderTextColor={COLORS.textDisabled}
                            />
                        </View>
                    </View>

                    {renderPicker('Culture à certifier', selectedCulture, setSelectedCulture, cultures, 'nom', 'id')}
                    {renderPicker('Statut', statutProducteur, setStatutProducteur,
                        [{ label: 'Nouveau', value: 'Nouveau' }, { label: 'Ancien', value: 'Ancien' }], 'label', 'value')}

                    <View style={styles.superficieBox}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.superficieLabel}>Superficie (auto via carte)</Text>
                            <Text style={styles.superficieValue}>{superficie || '0.0000'} ha</Text>
                        </View>
                        <TouchableOpacity style={styles.mapIconBtn} onPress={openMap}>
                            <MaterialCommunityIcons name="map-marker-plus" size={26} color="#fff" />
                        </TouchableOpacity>
                    </View>

                    {coordonnees && (
                        <View style={styles.coordsBadge}>
                            <MaterialCommunityIcons name="map-check" size={14} color="#2E7D32" />
                            <Text style={styles.coordsBadgeText}>{coordonnees.length} points GPS — {superficie} ha</Text>
                            <TouchableOpacity onPress={openMap} style={styles.editCoordsBtn}>
                                <MaterialCommunityIcons name="pencil" size={14} color={COLORS.identification} />
                                <Text style={styles.editCoordsText}>Modifier</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                <View style={styles.sectionBlock}>
                    <View style={styles.sectionRow}>
                        <Text style={styles.sectionBigTitle}>Historique</Text>
                        <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowHistModal(true)}>
                            <MaterialCommunityIcons name="plus-box-outline" size={32} color={COLORS.identification} />
                        </TouchableOpacity>
                    </View>
                    {historique.length === 0 ? (
                        <Text style={styles.emptyText}>Aucun historique ajouté</Text>
                    ) : (
                        historique.map((h) => (
                            <View key={h.id} style={styles.histItemCard}>
                                <View style={styles.histItemInfo}>
                                    <Text style={styles.histItemTitle}>{h.annee} — {h.cropLabel || 'Culture'}</Text>
                                    <Text style={styles.histItemSub}>{h.chemicals.length > 0 ? h.chemicals.join(', ') : 'Aucun produit chimique'}</Text>
                                </View>
                                <TouchableOpacity onPress={() => removeHistorique(h.id)}>
                                    <MaterialCommunityIcons name="close-circle" size={24} color={COLORS.error} />
                                </TouchableOpacity>
                            </View>
                        ))
                    )}
                </View>

                <View style={styles.sectionBlock}>
                    <Text style={styles.sectionBigTitle}>COMPRÉHENSION DE L'AGRICULTURE BIOLOGIQUE ET LA GESTION DE L'ENVIRONNEMENT</Text>
                </View>
                <View style={styles.togglesCard}>
                    {renderToggle('Participation aux formations', participationFormations, setParticipationFormations)}
                    {renderToggle('Production parallèle', productionParallele, setProductionParallele)}
                    {renderToggle('Diversité Biologique encouragée', diversiteBiologique, setDiversiteBiologique)}
                    {renderToggle('Gestion de déchets', gestionDechets, setGestionDechets)}
                    {renderToggle("Présence d'emballage de produits non conformes", emballageNonConforme, setEmballageNonConforme)}
                    {renderToggle('Rotation de cultures', rotationCultures, setRotationCultures)}
                    {renderToggle('Isolement des parcelles', isolementParcelles, setIsolementParcelles)}
                    {renderToggle('Préparation du sol', preparationSol, setPreparationSol)}
                    {renderToggle('Fertilisation', fertilisation, setFertilisation)}
                    {renderToggle('Semences', semences, setSemences)}
                    {renderToggle('Gestion des adventices', gestionAdventices, setGestionAdventices)}
                    {renderToggle('Gestion des ravageurs et phytomaladie', gestionRavageurs, setGestionRavageurs)}
                    {renderToggle('Récolte', recolte, setRecolte)}
                    {renderToggle('Stockage', stockage, setStockage)}
                </View>

                <View style={styles.commentCard}>
                    <View style={styles.floatingInputContainer}>
                        <View style={styles.floatingLabelContainer}>
                            <Text style={styles.floatingLabel}>Commentaire</Text>
                        </View>
                        <View style={[styles.floatingInputRow, { height: 'auto', minHeight: 80, alignItems: 'flex-start', paddingVertical: 10 }]}>
                            <TextInput
                                style={[styles.floatingInputValue, { textAlignVertical: 'top' }]}
                                value={commentaire}
                                onChangeText={setCommentaire}
                                placeholder=""
                                placeholderTextColor={COLORS.textDisabled}
                                multiline
                                numberOfLines={3}
                            />
                        </View>
                    </View>
                </View>

                <View style={styles.sectionBlock}>
                    <Text style={styles.sectionBigTitle}>CALENDRIER DES OPÉRATIONS CULTURALES, CULTURES À CERTIFIER</Text>
                </View>
                <View style={styles.calendarCard}>
                    <DateInput label="Préparation du sol/labour" value={datePrepSol} onPress={() => openPicker('datePrepSol')} />
                    <DateInput label="Semis" value={dateSemis} onPress={() => openPicker('dateSemis')} />
                    <DateInput label="1er Sarclage" value={dateSarclage1} onPress={() => openPicker('dateSarclage1')} />
                    <DateInput label="2eme Sarclage" value={dateSarclage2} onPress={() => openPicker('dateSarclage2')} />
                    <DateInput label="Apport fumier/Engrais organique" value={dateFertilisation} onPress={() => openPicker('dateFertilisation')} />
                    <DateInput label="Traitement d'induction florale (TIF)" value={dateTif} onPress={() => openPicker('dateTif')} />
                    <View style={styles.floatingInputContainer}>
                        <View style={styles.floatingLabelContainer}>
                            <Text style={styles.floatingLabel}>Produit utilisé (TIF)</Text>
                        </View>
                        <View style={styles.floatingInputRow}>
                            <TextInput
                                style={styles.floatingInputValue}
                                value={produitTif}
                                onChangeText={setProduitTif}
                                placeholder=""
                                placeholderTextColor={COLORS.textDisabled}
                            />
                        </View>
                    </View>
                    <DateInput label="Récolte" value={dateRecolte} onPress={() => openPicker('dateRecolte')} />
                </View>

                <View style={styles.sectionBlock}>
                    <View style={styles.sectionRow}>
                        <Text style={styles.sectionBigTitle}>Arbres</Text>
                        <TouchableOpacity style={styles.addIconBtn} onPress={() => setShowArbreModal(true)}>
                            <MaterialCommunityIcons name="plus-box-outline" size={28} color={COLORS.textSecondary} />
                        </TouchableOpacity>
                    </View>
                    {arbres.length === 0
                        ? <Text style={styles.emptyText}>Aucun arbre ajouté</Text>
                        : arbres.map((a, i) => (
                            <View key={i} style={styles.arbreRow}>
                                <Text style={styles.arbreText}>{a.nom}</Text>
                                <Text style={styles.arbreCount}>{a.nombre}</Text>
                            </View>
                        ))}
                </View>

                <View style={styles.card}>
                    {renderPicker('Niveau de pente', niveauPente, setNiveauPente, [
                        { label: 'Sans pente', value: 'WITHOUT' },
                        { label: 'Faible', value: 'LOW' },
                        { label: 'Modérée', value: 'MODERATE' },
                        { label: 'Forte', value: 'HIGH' },
                    ], 'label', 'value')}
                    {renderPicker('Type de culture', typeCulture, setTypeCulture, [
                        { label: 'Culture unique', value: 'SINGLE' },
                        { label: 'Culture mixte', value: 'MIXED' },
                        { label: 'Agroforesterie', value: 'AGROFORESTRY' },
                    ], 'label', 'value')}
                    <View style={styles.inlineToggle}>
                        <Switch trackColor={{ false: COLORS.border, true: COLORS.identification }} thumbColor="#fff" onValueChange={setCoursEau} value={coursEau} />
                        <Text style={styles.inlineToggleLabel}>A des cours d'eau à proximité ?</Text>
                    </View>
                    <View style={styles.inlineToggle}>
                        <Switch trackColor={{ false: COLORS.border, true: COLORS.identification }} thumbColor="#fff" onValueChange={setMaisons} value={maisons} />
                        <Text style={styles.inlineToggleLabel}>Ya-t'il des maisons environnantes ?</Text>
                    </View>
                    {renderPicker('Cultures à proximité', culturesProximite, setCulturesProximite, cultures, 'nom', 'id')}
                    {renderPicker('Rencontre avec', rencontreAvec, setRencontreAvec, [
                        { label: 'Producteur', value: 'Producteur' },
                        { label: 'Femme du producteur', value: 'Femme du producteur' },
                        { label: 'Un enfant du producteur', value: 'Un enfant du producteur' },
                        { label: 'Membre de l\'OP', value: 'Membre de l\'OP' },
                    ], 'label', 'value')}
                </View>

                <TouchableOpacity style={styles.photoBox} onPress={takePhoto}>
                    {photoURI
                        ? <Image source={{ uri: photoURI }} style={styles.fullImage} />
                        : <MaterialCommunityIcons name="image-outline" size={48} color={COLORS.textDisabled} />}
                </TouchableOpacity>

                <View style={styles.signatureSection}>
                    <View style={styles.signatureHeader}>
                        <Text style={styles.signatureLabel}>Signature du producteur</Text>
                        {signatureURI && (
                            <TouchableOpacity onPress={clearSignature}>
                                <MaterialCommunityIcons name="delete-sweep-outline" size={24} color={COLORS.error} />
                            </TouchableOpacity>
                        )}
                    </View>
                    <TouchableOpacity style={styles.signatureBox} onPress={() => setSignatureVisible(true)}>
                        {signatureURI
                            ? <Image source={{ uri: signatureURI }} style={styles.fullImage} resizeMode="contain" />
                            : <View style={styles.signaturePlaceholder}>
                                <MaterialCommunityIcons name="draw" size={32} color={COLORS.textDisabled} />
                                <Text style={styles.signaturePlaceholderText}>Appuyer pour signer</Text>
                            </View>
                        }
                    </TouchableOpacity>
                </View>

                <TouchableOpacity
                    style={[styles.submitBtn, editId && styles.submitBtnCorrection, submitting && styles.btnDisabled]}
                    onPress={handleSubmit}
                    disabled={submitting}
                >
                    {submitting
                        ? <ActivityIndicator color="#fff" />
                        : <Text style={styles.submitBtnText}>{editId ? 'Renvoyer pour validation' : 'Sauvegarder'}</Text>}
                </TouchableOpacity>

                <View style={{ height: 60 }} />
            </ScrollView>

            <View style={[styles.offlinePill, { backgroundColor: offlineReady ? '#2E7D32' : '#F57F17' }]}>
                <MaterialCommunityIcons name={offlineReady ? 'wifi-off' : 'wifi'} size={14} color="#fff" />
            </View>

            {/* Modal CARTE — levé GPS de la parcelle */}
            <ParcelMapModal
                visible={mapVisible}
                initialPoints={coordonnees}
                onCancel={() => setMapVisible(false)}
                onValidate={handleMapValidate}
            />

            {/* Modal HISTORIQUE */}
            <Modal visible={showHistModal} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, styles.modalTitleLarge]}>Ajouter un historique</Text>
                            <TouchableOpacity onPress={() => setShowHistModal(false)}>
                                <MaterialCommunityIcons name="close" size={24} color="#666" />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.inputWrapper}>
                            <TextInput style={styles.textInput} value={histAnnee} onChangeText={setHistAnnee} placeholder="Année" placeholderTextColor={COLORS.textDisabled} keyboardType="numeric" />
                        </View>
                        <View style={styles.pickerWrapper}>
                            <Picker selectedValue={histCrop} onValueChange={(val, idx) => { setHistCrop(val); if (idx > 0) setHistCropsLabel(cultures[idx - 1].nom); }} style={styles.pickerModal}>
                                <Picker.Item label="Culture" value="" color={COLORS.textDisabled} />
                                {cultures.map((c) => (<Picker.Item key={c.id} label={c.nom} value={c.id} />))}
                            </Picker>
                        </View>
                        <TouchableOpacity style={styles.customSelect} onPress={() => setShowChemModal(true)}>
                            <Text style={[styles.selectText, (histChemicals.herbicides || histChemicals.engrais) ? {} : { color: COLORS.textDisabled }]}>
                                {(histChemicals.herbicides || histChemicals.engrais) ? `${histChemicals.herbicides ? 'Herbicides' : ''}${histChemicals.herbicides && histChemicals.engrais ? ', ' : ''}${histChemicals.engrais ? 'Engrais chimique' : ''}` : 'Chemicals'}
                            </Text>
                            <MaterialCommunityIcons name="chevron-down" size={24} color="#666" />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.modalSubmitBtn} onPress={handleAddHistorique}>
                            <Text style={[styles.modalSubmitText, styles.texteLargeurPleine]}>Ajouter</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Sub-Modal CHEMICALS */}
            <Modal visible={showChemModal} animationType="fade" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalSmallContent}>
                        <Text style={styles.modalSubTitle}>Sélectionnner Chemicals</Text>
                        <TouchableOpacity style={styles.checkRow} onPress={() => setHistChemicals(prev => ({ ...prev, herbicides: !prev.herbicides }))}>
                            <Text style={styles.checkLabel}>Herbicides</Text>
                            <MaterialCommunityIcons name={histChemicals.herbicides ? "checkbox-marked" : "checkbox-blank-outline"} size={24} color={histChemicals.herbicides ? COLORS.identification : "#666"} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.checkRow} onPress={() => setHistChemicals(prev => ({ ...prev, engrais: !prev.engrais }))}>
                            <Text style={styles.checkLabel}>Engrais chimique</Text>
                            <MaterialCommunityIcons name={histChemicals.engrais ? "checkbox-marked" : "checkbox-blank-outline"} size={24} color={histChemicals.engrais ? COLORS.identification : "#666"} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.okBtn} onPress={() => setShowChemModal(false)}>
                            <Text style={styles.okBtnText}>OK</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Modal SIGNATURE */}
            <Modal visible={signatureVisible} animationType="slide">
                <View style={styles.sigContainer}>
                    <View style={styles.sigHeader}>
                        <Text style={styles.sigTitle}>Signature du producteur</Text>
                        <Text style={styles.sigSubtitle}>Signez dans le cadre blanc ci-dessous</Text>
                    </View>
                    <View style={styles.sigCanvas}>
                        <SignatureScreen ref={refSignature} onOK={handleSignature} onEmpty={() => Alert.alert('Attention', 'Veuillez signer avant de valider.')} descriptionText=""
                            webStyle={`.m-signature-pad { border:none; box-shadow:none; height:100%; } .m-signature-pad--footer { display:none; } body,html { height:100%; overflow:hidden; background:#fff; }`} />
                    </View>
                    <View style={styles.sigBtns}>
                        <TouchableOpacity style={styles.sigBtnEffacer} onPress={() => refSignature.current?.clearSignature()}>
                            <MaterialCommunityIcons name="eraser" size={22} color="#fff" />
                            <Text style={styles.sigBtnText}>Effacer</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.sigBtnValider} onPress={() => refSignature.current?.readSignature()}>
                            <MaterialCommunityIcons name="check-circle" size={22} color="#fff" />
                            <Text style={styles.sigBtnText}>Valider</Text>
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity style={styles.sigBtnAnnuler} onPress={() => setSignatureVisible(false)}>
                        <Text style={styles.sigBtnAnnulerText}>Annuler et fermer</Text>
                    </TouchableOpacity>
                </View>
            </Modal>

            {/* Modal ARBRE */}
            <Modal visible={showArbreModal} transparent animationType="slide">
                <View style={styles.arbreModalOverlay}>
                    <View style={styles.arbreModalBox}>
                        <Text style={styles.arbreModalTitle}>Ajouter un arbre</Text>
                        <TextInput style={styles.arbreInput} value={currentArbreNom} onChangeText={setCurrentArbreNom} placeholder="Nom de l'arbre" placeholderTextColor={COLORS.textDisabled} />
                        <TextInput style={styles.arbreInput} value={currentArbreNombre} onChangeText={setCurrentArbreNombre} placeholder="Nombre" keyboardType="numeric" placeholderTextColor={COLORS.textDisabled} />
                        <View style={styles.arbreModalBtns}>
                            <TouchableOpacity style={styles.arbreBtnCancel} onPress={() => setShowArbreModal(false)}>
                                <Text style={styles.arbreBtnText}>Annuler</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.arbreBtnAdd} onPress={handleAddArbre}>
                                <Text style={[styles.arbreBtnText, { color: '#fff' }]}>Ajouter</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {downloadingTiles && (
                <View style={styles.downloadOverlay}>
                    <ActivityIndicator size="large" color="#fff" />
                    <Text style={styles.downloadText}>Téléchargement cartes offline...</Text>
                    <View style={styles.progressBar}>
                        <View style={[styles.progressFill, { width: `${downloadProgress}%` }]} />
                    </View>
                    <Text style={styles.downloadPct}>{downloadProgress}%</Text>
                </View>
            )}

            {showPicker && (
                <DateTimePicker value={getPickerDate()} mode="date" display="default" onChange={onPickerChange} />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F5F5F5' },
    scrollArea: { flex: 1 },
    card: { backgroundColor: '#fff', marginBottom: 8, paddingVertical: 12, paddingHorizontal: 16 },
    togglesCard: { backgroundColor: '#fff', marginBottom: 8 },
    calendarCard: { backgroundColor: '#fff', marginBottom: 8, paddingHorizontal: 16, paddingVertical: 12 },
    commentCard: { backgroundColor: '#fff', marginBottom: 8, paddingHorizontal: 16, paddingVertical: 8 },
    floatingInputContainer: { position: 'relative', marginBottom: 16, marginTop: 8 },
    floatingLabelContainer: { position: 'absolute', top: -10, left: 12, backgroundColor: '#fff', paddingHorizontal: 6, zIndex: 1 },
    floatingLabel: { fontSize: 12, color: '#666' },
    floatingInputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#555', borderRadius: 8, paddingHorizontal: 14, minHeight: 52, backgroundColor: '#fff' },
    floatingInputValue: { flex: 1, fontSize: 16, color: '#111' },
    picker: { flex: 1, height: 52, color: COLORS.textPrimary, backgroundColor: 'transparent' },
    superficieBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#E0E0E0' },
    superficieLabel: { fontSize: 12, color: COLORS.textDisabled, marginBottom: 2 },
    superficieValue: { fontSize: 22, fontWeight: '900', color: '#111' },
    mapIconBtn: { width: 52, height: 52, borderRadius: 14, backgroundColor: '#1A1A2E', alignItems: 'center', justifyContent: 'center' },
    coordsBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 16, marginBottom: 10, padding: 8, backgroundColor: '#E8F5E9', borderRadius: 8 },
    coordsBadgeText: { fontSize: 12, fontWeight: '700', color: '#2E7D32', flex: 1 },
    editCoordsBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    editCoordsText: { fontSize: 11, color: COLORS.identification, fontWeight: '700' },
    sectionBlock: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8, backgroundColor: '#F5F5F5' },
    sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    sectionBigTitle: { fontSize: 14, fontWeight: '800', color: '#111', flex: 1 },
    addIconBtn: { padding: 4 },
    emptyText: { textAlign: 'center', color: COLORS.textDisabled, fontSize: 13, marginTop: 8 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
    toggleLabel: { fontSize: 15, color: '#111', flex: 1, paddingRight: 12 },
    inlineToggle: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderBottomWidth: 1, borderBottomColor: '#E0E0E0' },
    inlineToggleLabel: { fontSize: 15, color: '#111', flex: 1 },
    arbreRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F0F0F0', backgroundColor: '#fff' },
    arbreText: { fontSize: 14, color: '#111' },
    arbreCount: { fontSize: 14, fontWeight: 'bold', color: COLORS.identification },
    photoBox: { height: 120, backgroundColor: '#fff', marginBottom: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    fullImage: { width: '100%', height: '100%' },
    signatureSection: { backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, marginBottom: 8 },
    signatureHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    signatureLabel: { fontSize: 15, color: '#111', fontWeight: '600' },
    signatureBox: { height: 160, borderWidth: 1, borderColor: '#E0E0E0', borderRadius: 8, backgroundColor: '#FAFAFA', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
    signaturePlaceholder: { alignItems: 'center', gap: 8 },
    signaturePlaceholderText: { fontSize: 13, color: COLORS.textDisabled },
    submitBtn: { backgroundColor: '#1A1A2E', margin: 16, padding: 18, borderRadius: 40, alignItems: 'center' },
    submitBtnText: { color: '#fff', fontWeight: '900', fontSize: 16 },
    submitBtnCorrection: { backgroundColor: '#DC2626' },
    rejetBanner: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 16, padding: 14, margin: 12, marginBottom: 8 },
    rejetHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    rejetTitle: { flex: 1, fontSize: 14, fontWeight: '800', color: '#991B1B' },
    rejetMotif: { fontSize: 15, color: '#7F1D1D', marginTop: 8, lineHeight: 21 },
    rejetHint: { fontSize: 12, color: '#B91C1C', marginTop: 8 },
    btnDisabled: { opacity: 0.6 },
    offlinePill: { position: 'absolute', bottom: 100, right: 16, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', elevation: 6 },
    sigContainer: { flex: 1, backgroundColor: '#F5F5F5' },
    sigHeader: { paddingTop: 55, paddingBottom: 16, paddingHorizontal: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E0E0E0', alignItems: 'center' },
    sigTitle: { fontSize: 18, fontWeight: '800', color: '#111' },
    sigSubtitle: { fontSize: 13, color: '#666', marginTop: 4 },
    sigCanvas: { height: 320, backgroundColor: '#fff', margin: 16, borderRadius: 12, overflow: 'hidden', elevation: 3, borderWidth: 1, borderColor: '#E0E0E0' },
    sigBtns: { flexDirection: 'row', paddingHorizontal: 16, gap: 12, marginBottom: 12 },
    sigBtnEffacer: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#757575', padding: 16, borderRadius: 12, gap: 8 },
    sigBtnValider: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#2E7D32', padding: 16, borderRadius: 12, gap: 8 },
    sigBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
    sigBtnAnnuler: { padding: 14, alignItems: 'center' },
    sigBtnAnnulerText: { color: '#E53935', fontWeight: '700', fontSize: 15 },
    arbreModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    arbreModalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24 },
    arbreModalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 16 },
    arbreInput: { borderWidth: 1, borderColor: '#E0E0E0', borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 12, color: '#111' },
    arbreModalBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
    arbreBtnCancel: { flex: 1, backgroundColor: '#F0F0F0', borderRadius: 10, padding: 14, alignItems: 'center' },
    arbreBtnAdd: { flex: 1, backgroundColor: COLORS.identification, borderRadius: 10, padding: 14, alignItems: 'center' },
    arbreBtnText: { fontWeight: 'bold', fontSize: 15 },
    downloadOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', gap: 16 },
    downloadText: { color: '#fff', fontWeight: '800', fontSize: 16 },
    progressBar: { width: '70%', height: 10, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 5, overflow: 'hidden' },
    progressFill: { height: '100%', backgroundColor: '#fff', borderRadius: 5 },
    downloadPct: { color: '#fff', fontWeight: '900', fontSize: 20 },
    histItemCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, padding: 16, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: '#E0E0E0', ...SHADOWS.small },
    histItemInfo: { flex: 1 },
    histItemTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
    histItemSub: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
    modalContent: { backgroundColor: '#fff', borderRadius: 24, padding: 24, ...SHADOWS.medium },
    modalSmallContent: { backgroundColor: '#fff', borderRadius: 24, padding: 24, marginHorizontal: 10, ...SHADOWS.medium },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
    modalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
    modalSubTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16 },
    inputWrapper: { marginBottom: 12 },
    textInput: { borderWidth: 1, borderColor: '#D0D0D0', borderRadius: 10, padding: 14, fontSize: 15, color: '#111' },
    pickerWrapper: { borderWidth: 1, borderColor: '#D0D0D0', borderRadius: 10, marginBottom: 12, overflow: 'hidden' },
    // Sans flex: 1 : dans un conteneur en colonne, flex: 1 écrasait la liste à 0 px (culture invisible)
    pickerModal: { height: 56, color: COLORS.textPrimary },
    // Largeur imposée : évite que le dernier mot / la dernière lettre soit coupé sur certains Android
    modalTitleLarge: { flex: 1, marginRight: 12 },
    texteLargeurPleine: { alignSelf: 'stretch', textAlign: 'center' },
    customSelect: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#D0D0D0', height: 56, borderRadius: 10, paddingHorizontal: 14, marginTop: 12, backgroundColor: '#fff' },
    selectText: { flex: 1, fontSize: 15, color: '#111' },
    checkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: '#F0F0F0' },
    checkLabel: { fontSize: 16, color: COLORS.textPrimary },
    okBtn: { backgroundColor: COLORS.identification, paddingVertical: 12, paddingHorizontal: 30, borderRadius: 25, alignSelf: 'flex-end', marginTop: 24 },
    okBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
    modalSubmitBtn: { backgroundColor: COLORS.identification, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginTop: 32 },
    modalSubmitText: { color: '#fff', fontSize: 16, fontWeight: '900' },
});