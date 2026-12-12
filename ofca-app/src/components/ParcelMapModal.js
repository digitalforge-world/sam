import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Modal,
    ActivityIndicator, Linking, Platform,
} from 'react-native';
import * as Location from 'expo-location';
import { WebView } from 'react-native-webview';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme';
import {
    distanceMeters, polygonAreaHectares, perimeterMeters,
    isSelfIntersecting, sortByAngle, averageFixes,
} from '../utils/geo';

// Token public Mapbox (pk.…), injecté au build — jamais écrit dans le code.
// En local : ofca-app/.env (non versionné, voir .env.example). Builds EAS : variable d'environnement EAS.
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || '';
const DEFAULT_CENTER = { latitude: 6.1807829, longitude: 1.2399676 };

// ─────────────────────────────────────────────────────────────
// CALIBRAGE DU LEVÉ GPS
// Chaque sommet de parcelle = moyenne pondérée de plusieurs mesures GPS
// fraîches, dont la précision est sous le seuil exigé.
// ─────────────────────────────────────────────────────────────
export const GPS = {
    GOOD_ACCURACY_M: 5,         // ≤ 5 m : excellent (vert)
    MAX_ACCURACY_M: 10,         // > 10 m : mesure rejetée pour un sommet
    SAMPLES_PER_POINT: 5,       // mesures moyennées par sommet (~1 par seconde)
    MIN_SAMPLES_ON_TIMEOUT: 3,  // minimum accepté si le délai est dépassé
    CAPTURE_TIMEOUT_MS: 20000,
    MIN_POINT_SPACING_M: 2,     // en dessous : probablement un doublon
};

const gpsQuality = (accuracy) => {
    if (accuracy == null) return { color: '#757575', label: 'Recherche du signal GPS…' };
    if (accuracy <= GPS.GOOD_ACCURACY_M) return { color: '#2E7D32', label: 'Excellente' };
    if (accuracy <= GPS.MAX_ACCURACY_M) return { color: '#EF6C00', label: 'Acceptable' };
    return { color: '#D32F2F', label: 'Faible, patientez à découvert' };
};

const pointColor = (p, i) => {
    if (p.lowAccuracy) return '#D32F2F';
    if (p.manual) return '#8E24AA';
    return i === 0 ? '#2E7D32' : '#1976D2';
};

const formatMeters = (m) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

/**
 * Vérifie permission + GPS activé + position PRÉCISE (pas « approximative »).
 * À appeler avant d'ouvrir la carte.
 */
export async function ensureGpsReady() {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
        Alert.alert('Permission refusée', "L'accès à la localisation est nécessaire pour tracer la parcelle.");
        return false;
    }
    const approximate = perm.android?.accuracy === 'coarse' || perm.ios?.accuracy === 'reduced';
    if (approximate) {
        Alert.alert(
            'Position approximative',
            "Le téléphone ne fournit qu'une position approximative (plusieurs centaines de mètres d'erreur).\n\n" +
            "Dans les paramètres de l'application, autorisez la « Position exacte » puis réessayez.",
            [{ text: 'Annuler', style: 'cancel' }, { text: 'Ouvrir les paramètres', onPress: () => Linking.openSettings() }],
        );
        return false;
    }
    if (!(await Location.hasServicesEnabledAsync())) {
        try {
            if (Platform.OS !== 'android') throw new Error('disabled');
            await Location.enableNetworkProviderAsync();
        } catch {
            Alert.alert('GPS désactivé', 'Activez la localisation du téléphone pour tracer la parcelle.');
            return false;
        }
    }
    return true;
}

// ─────────────────────────────────────────────────────────────
// MAPBOX MAP HTML
// La WebView ne fait qu'afficher : la source de vérité des points est côté React Native.
// ─────────────────────────────────────────────────────────────
const MAP_STYLES = {
    satellite: 'mapbox://styles/mapbox/satellite-streets-v12',
    streets: 'mapbox://styles/mapbox/streets-v12',
};

function buildMapboxHTML(center, points, { linked = false, baseStyle = 'satellite' } = {}) {
    const ptsJSON = JSON.stringify(points);
    const centerLat = center?.latitude ?? DEFAULT_CENTER.latitude;
    const centerLng = center?.longitude ?? DEFAULT_CENTER.longitude;

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
  <link href="https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.css" rel="stylesheet">
  <script src="https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.js"></script>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    html,body,#map{width:100%;height:100%;overflow:hidden;background:#dcd8cf}
    .pt{width:28px;height:28px;border-radius:50%;border:3px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font:bold 11px sans-serif;box-shadow:0 2px 5px rgba(0,0,0,.45)}
    .me{width:18px;height:18px;border-radius:50%;background:#1E88E5;border:3px solid #fff;animation:pulse 2s infinite}
    @keyframes pulse{0%{box-shadow:0 0 0 0 rgba(30,136,229,.6)}70%{box-shadow:0 0 0 12px rgba(30,136,229,0)}100%{box-shadow:0 0 0 0 rgba(30,136,229,0)}}
    .offline{display:flex;height:100%;align-items:center;justify-content:center;text-align:center;padding:24px;font:14px sans-serif;color:#555;line-height:1.5}
  </style>
</head>
<body>
<div id="map"></div>
<script>
  var STYLES = ${JSON.stringify(MAP_STYLES)};
  var reviewMode = false;
  var linked = ${linked ? 'true' : 'false'};
  var pts = ${ptsJSON};
  var markers = [];
  var userMarker = null, userLoc = null;
  var styleReady = false;
  var map = null;
  var EMPTY = { type: 'FeatureCollection', features: [] };

  function post(msg) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }

  function accColor(acc) { return acc <= ${GPS.GOOD_ACCURACY_M} ? '#2E7D32' : (acc <= ${GPS.MAX_ACCURACY_M} ? '#EF6C00' : '#D32F2F'); }

  // Cercle géographique (rayon en mètres) représentant la précision GPS
  function circle(lng, lat, radius) {
    var out = [], n = 48, R = 6378137;
    for (var i = 0; i <= n; i++) {
      var a = 2 * Math.PI * i / n;
      out.push([
        lng + (radius * Math.sin(a)) / (R * Math.cos(lat * Math.PI / 180)) * 180 / Math.PI,
        lat + (radius * Math.cos(a)) / R * 180 / Math.PI
      ]);
    }
    return out;
  }

  function ensureLayers() {
    ['acc', 'parcel', 'path'].forEach(function(id) {
      if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: EMPTY });
    });
    if (!map.getLayer('acc-fill')) map.addLayer({ id: 'acc-fill', type: 'fill', source: 'acc', paint: { 'fill-color': '#1E88E5', 'fill-opacity': 0.18 } });
    if (!map.getLayer('acc-line')) map.addLayer({ id: 'acc-line', type: 'line', source: 'acc', paint: { 'line-color': '#1E88E5', 'line-width': 1.5, 'line-opacity': 0.8 } });
    if (!map.getLayer('parcel-fill')) map.addLayer({ id: 'parcel-fill', type: 'fill', source: 'parcel', paint: { 'fill-color': '#27AE60', 'fill-opacity': 0.25 } });
    if (!map.getLayer('parcel-line')) map.addLayer({ id: 'parcel-line', type: 'line', source: 'parcel', paint: { 'line-color': '#27AE60', 'line-width': 3 } });
    if (!map.getLayer('path-line')) map.addLayer({ id: 'path-line', type: 'line', source: 'path', paint: { 'line-color': '#FFC107', 'line-width': 3, 'line-dasharray': [2, 1.5] } });
  }

  function refreshParcel() {
    if (!map || !styleReady) return;
    ensureLayers();
    var ring = pts.map(function(p) { return [p.longitude, p.latitude]; });
    var closed = (linked || reviewMode) && ring.length >= 3;
    map.getSource('parcel').setData(closed
      ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring.concat([ring[0]])] } }
      : EMPTY);
    // Avant fermeture : chemin parcouru, dans l'ordre de prise des points
    map.getSource('path').setData(!closed && ring.length >= 2
      ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } }
      : EMPTY);
    var c = reviewMode ? '#FF6F00' : '#27AE60';
    map.setPaintProperty('parcel-fill', 'fill-color', c);
    map.setPaintProperty('parcel-line', 'line-color', c);
  }

  function refreshUser() {
    if (!map || !styleReady || !userLoc) return;
    ensureLayers();
    map.getSource('acc').setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [circle(userLoc.lng, userLoc.lat, userLoc.acc)] } });
    var c = accColor(userLoc.acc);
    map.setPaintProperty('acc-fill', 'fill-color', c);
    map.setPaintProperty('acc-line', 'line-color', c);
  }

  function pointColor(p, i) {
    if (p.lowAccuracy) return '#D32F2F';
    if (p.manual) return '#8E24AA';
    return i === 0 ? '#2E7D32' : '#1976D2';
  }

  function renderMarkers() {
    if (!map) return;
    markers.forEach(function(m) { m.remove(); });
    markers = [];
    pts.forEach(function(pt, i) {
      var el = document.createElement('div');
      el.className = 'pt';
      el.style.background = pointColor(pt, i);
      el.textContent = String(i + 1);
      var m = new mapboxgl.Marker({ element: el, draggable: reviewMode })
        .setLngLat([pt.longitude, pt.latitude])
        .addTo(map);
      if (reviewMode) {
        m.on('dragend', function() {
          var ll = m.getLngLat();
          post({ type: 'pointMoved', index: i, lat: ll.lat, lng: ll.lng });
        });
      }
      el.addEventListener('click', function(e) { e.stopPropagation(); post({ type: 'pointTapped', index: i }); });
      markers.push(m);
    });
  }

  // ── API appelée depuis React Native (injectJavaScript) ──
  function redraw(p) { pts = p; renderMarkers(); refreshParcel(); }

  function setMode(review, isLinked) { reviewMode = review; linked = isLinked; renderMarkers(); refreshParcel(); }

  function setUserLocation(lat, lng, acc) {
    userLoc = { lat: lat, lng: lng, acc: acc };
    if (!map) return;
    if (!userMarker) {
      var el = document.createElement('div');
      el.className = 'me';
      userMarker = new mapboxgl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
    } else {
      userMarker.setLngLat([lng, lat]);
    }
    refreshUser();
  }

  function centerOn(lat, lng) {
    if (!map) return;
    map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 18), duration: 600 });
  }

  function fitParcel() {
    if (!map || pts.length < 2) return;
    var b = new mapboxgl.LngLatBounds();
    pts.forEach(function(p) { b.extend([p.longitude, p.latitude]); });
    map.fitBounds(b, { padding: { top: 140, bottom: 250, left: 50, right: 70 }, maxZoom: 20, duration: 500 });
  }

  function setBaseStyle(name) {
    if (!map || !STYLES[name]) return;
    styleReady = false;
    map.setStyle(STYLES[name]);
  }

  var TOKEN = ${JSON.stringify(MAPBOX_TOKEN)};
  if (typeof mapboxgl === 'undefined' || !TOKEN) {
    document.getElementById('map').innerHTML = '<div class="offline">' +
      (TOKEN ? 'Fond de carte indisponible (pas de connexion internet).'
             : 'Fond de carte non configuré (token Mapbox absent de ce build).') +
      '<br><br>La capture GPS et le calcul de la superficie continuent de fonctionner.</div>';
  } else {
    mapboxgl.accessToken = TOKEN;
    map = new mapboxgl.Map({
      container: 'map',
      style: STYLES['${baseStyle}'] || STYLES.satellite,
      center: [${centerLng}, ${centerLat}],
      zoom: 18,
      maxZoom: 21,
      dragRotate: false,
      pitchWithRotate: false
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new mapboxgl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    // Déclenché au chargement initial ET après chaque changement de fond de carte
    map.on('style.load', function() { styleReady = true; refreshParcel(); refreshUser(); });
    map.once('load', function() { if (pts.length >= 2) fitParcel(); });
    renderMarkers();
  }
</script>
</body>
</html>`;
}

// ─────────────────────────────────────────────────────────────
// COMPOSANT
// ─────────────────────────────────────────────────────────────
/**
 * Carte plein écran pour relever le contour d'une parcelle au GPS.
 * @param visible        afficher la carte
 * @param initialPoints  contour existant (modification) ou [] / null
 * @param onCancel       () => void
 * @param onValidate     (points) => void : points dans l'ordre du contour
 */
export default function ParcelMapModal({ visible, initialPoints, onCancel, onValidate }) {
    const insets = useSafeAreaInsets();
    const webViewRef = useRef(null);

    const [mapHTML, setMapHTML] = useState('');
    const [mapStyle, setMapStyle] = useState('satellite');
    const [points, setPoints] = useState([]);
    const [linked, setLinked] = useState(false);
    const [reviewMode, setReviewMode] = useState(false);
    const [gpsFix, setGpsFix] = useState(null);
    const [capturing, setCapturing] = useState(false);
    const [captureCount, setCaptureCount] = useState(0);

    // Les refs évitent les closures périmées dans le callback de watchPositionAsync
    const pointsRef = useRef([]);
    const linkedRef = useRef(false);
    const reviewRef = useRef(false);
    const gpsFixRef = useRef(null);
    const watchSubRef = useRef(null);
    const watchTokenRef = useRef(0);
    const captureRef = useRef(null);
    const autoCenteredRef = useRef(false);

    const mapSource = useMemo(() => ({ html: mapHTML }), [mapHTML]);

    // ── Pont vers la WebView ─────────────────────────────────
    const runInMap = (js) => {
        webViewRef.current?.injectJavaScript(`try{${js}}catch(e){} true;`);
    };

    const applyPoints = (next) => {
        pointsRef.current = next;
        setPoints(next);
        runInMap(`redraw(${JSON.stringify(next)});`);
    };

    const applyMode = (review, isLinked) => {
        reviewRef.current = review;
        linkedRef.current = isLinked;
        setReviewMode(review);
        setLinked(isLinked);
        runInMap(`setMode(${review}, ${isLinked});${review ? ' fitParcel();' : ''}`);
    };

    // Re-synchronise la carte après (re)chargement de la page
    const syncMap = () => {
        runInMap(`setMode(${reviewRef.current}, ${linkedRef.current}); redraw(${JSON.stringify(pointsRef.current)});`);
        const fix = gpsFixRef.current;
        if (fix) runInMap(`setUserLocation(${fix.latitude}, ${fix.longitude}, ${fix.accuracy});`);
    };

    // ── Suivi GPS continu ────────────────────────────────────
    const cancelCapture = () => {
        if (captureRef.current) clearTimeout(captureRef.current.timer);
        captureRef.current = null;
        setCapturing(false);
        setCaptureCount(0);
    };

    const stopGpsWatch = () => {
        watchTokenRef.current += 1;
        watchSubRef.current?.remove();
        watchSubRef.current = null;
        cancelCapture();
    };

    const onGpsFix = (loc) => {
        const { latitude, longitude, accuracy } = loc.coords;
        const fix = { latitude, longitude, accuracy: accuracy ?? 999, timestamp: loc.timestamp };
        gpsFixRef.current = fix;
        setGpsFix(fix);
        runInMap(`setUserLocation(${latitude}, ${longitude}, ${fix.accuracy});`);

        if (!autoCenteredRef.current && pointsRef.current.length === 0) {
            autoCenteredRef.current = true;
            runInMap(`centerOn(${latitude}, ${longitude});`);
        }

        const cap = captureRef.current;
        if (!cap) return;
        // Uniquement des mesures NOUVELLES, reçues après l'appui sur « Point »
        if (cap.lastTimestamp != null && fix.timestamp <= cap.lastTimestamp) return;
        cap.lastTimestamp = fix.timestamp;
        cap.all.push(fix);
        if (fix.accuracy <= GPS.MAX_ACCURACY_M) {
            cap.good.push(fix);
            setCaptureCount(cap.good.length);
            if (cap.good.length >= GPS.SAMPLES_PER_POINT) finishCapture(cap.good, false);
        }
    };

    const startGpsWatch = async () => {
        const token = ++watchTokenRef.current;
        try {
            const sub = await Location.watchPositionAsync(
                { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
                onGpsFix,
            );
            if (token !== watchTokenRef.current) sub.remove(); // carte fermée entre-temps
            else watchSubRef.current = sub;
        } catch {
            Alert.alert('GPS indisponible', 'Impossible de démarrer la localisation. Vérifiez que le GPS est activé.');
        }
    };

    // ── Capture d'un sommet (moyenne de plusieurs mesures) ───
    const finishCapture = (fixes, forced) => {
        cancelCapture();
        const pt = averageFixes(fixes);
        if (!pt) return;
        if (forced) pt.lowAccuracy = true;

        const prev = pointsRef.current[pointsRef.current.length - 1];
        const gap = prev ? distanceMeters(prev, pt) : Infinity;
        if (gap < GPS.MIN_POINT_SPACING_M) {
            Alert.alert(
                'Point trop proche',
                `Ce point est à ${gap.toFixed(1)} m du point ${pointsRef.current.length}.\n\n` +
                "Déplacez-vous jusqu'au prochain angle de la parcelle avant de prendre un nouveau point.",
                [
                    { text: 'Ignorer ce point', style: 'cancel' },
                    { text: 'Ajouter quand même', onPress: () => applyPoints([...pointsRef.current, pt]) },
                ],
            );
            return;
        }
        applyPoints([...pointsRef.current, pt]);
    };

    const onCaptureTimeout = () => {
        const cap = captureRef.current;
        if (!cap) return;
        if (cap.good.length >= GPS.MIN_SAMPLES_ON_TIMEOUT) { finishCapture(cap.good, false); return; }
        const all = cap.all;
        cancelCapture();
        if (all.length === 0) {
            Alert.alert('Aucun signal GPS', 'Le téléphone ne reçoit aucune position. Vérifiez que la localisation est activée et placez-vous à découvert.');
            return;
        }
        const best = all.slice().sort((a, b) => a.accuracy - b.accuracy);
        const keep = best.slice(0, Math.max(1, Math.ceil(best.length / 2)));
        Alert.alert(
            'Signal GPS faible',
            `Meilleure précision obtenue : ± ${Math.round(best[0].accuracy)} m (exigé : ${GPS.MAX_ACCURACY_M} m maximum).\n\n` +
            'Éloignez-vous des arbres et des toits, attendez que le cercle devienne vert ou orange, puis réessayez.',
            [
                { text: 'Annuler', style: 'cancel' },
                { text: 'Forcer', onPress: () => finishCapture(keep, true) },
                { text: 'Réessayer', onPress: startCapture },
            ],
        );
    };

    const startCapture = () => {
        if (captureRef.current) return;
        captureRef.current = {
            good: [],
            all: [],
            lastTimestamp: gpsFixRef.current?.timestamp ?? null,
            timer: setTimeout(onCaptureTimeout, GPS.CAPTURE_TIMEOUT_MS),
        };
        setCaptureCount(0);
        setCapturing(true);
    };

    // ── Ouverture / fermeture ────────────────────────────────
    useEffect(() => {
        if (!visible) return undefined;
        let cancelled = false;
        const existing = Array.isArray(initialPoints) ? initialPoints : [];
        const isLinked = existing.length >= 3;
        pointsRef.current = existing;
        linkedRef.current = isLinked;
        reviewRef.current = false;
        autoCenteredRef.current = existing.length > 0;
        gpsFixRef.current = null;
        setPoints(existing);
        setLinked(isLinked);
        setReviewMode(false);
        setGpsFix(null);
        setMapHTML('');

        (async () => {
            let center = existing[0];
            if (!center) {
                const last = await Location.getLastKnownPositionAsync().catch(() => null);
                center = last?.coords ?? DEFAULT_CENTER;
            }
            if (cancelled) return;
            setMapHTML(buildMapboxHTML(center, existing, { linked: isLinked, baseStyle: mapStyle }));
            startGpsWatch();
        })();

        return () => { cancelled = true; stopGpsWatch(); };
    }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Actions ──────────────────────────────────────────────
    const confirmCancel = () => {
        if (pointsRef.current.length === 0) { onCancel(); return; }
        Alert.alert('Abandonner le tracé ?', 'Les points relevés non validés seront perdus.', [
            { text: 'Continuer le tracé', style: 'cancel' },
            { text: 'Abandonner', style: 'destructive', onPress: onCancel },
        ]);
    };

    const handleBack = () => {
        if (reviewRef.current) applyMode(false, linkedRef.current);
        else confirmCancel();
    };

    const centerOnUser = () => {
        const fix = gpsFixRef.current;
        if (!fix) { Alert.alert('GPS', 'Recherche du signal GPS en cours…'); return; }
        runInMap(`centerOn(${fix.latitude}, ${fix.longitude});`);
    };

    const toggleMapStyle = () => {
        const next = mapStyle === 'satellite' ? 'streets' : 'satellite';
        setMapStyle(next);
        runInMap(`setBaseStyle('${next}');`);
    };

    const deletePoint = (index) => {
        const next = pointsRef.current.filter((_, i) => i !== index);
        applyPoints(next);
        if (next.length < 3 && (linkedRef.current || reviewRef.current)) applyMode(false, false);
    };

    const undoLastPoint = () => {
        const n = pointsRef.current.length;
        if (!n) return;
        Alert.alert('Supprimer le dernier point ?', `Le point ${n} sera retiré du tracé.`, [
            { text: 'Annuler', style: 'cancel' },
            { text: 'Supprimer', style: 'destructive', onPress: () => deletePoint(pointsRef.current.length - 1) },
        ]);
    };

    const movePoint = (index, lat, lng) => {
        const next = pointsRef.current.map((p, i) => (i === index
            ? { latitude: Number(lat.toFixed(7)), longitude: Number(lng.toFixed(7)), manual: true }
            : p));
        applyPoints(next);
    };

    const showPointDetails = (index) => {
        const pt = pointsRef.current[index];
        if (!pt) return;
        const lines = [`Latitude : ${pt.latitude.toFixed(7)}`, `Longitude : ${pt.longitude.toFixed(7)}`];
        if (pt.manual) lines.push('Position ajustée manuellement');
        else if (pt.accuracy != null) lines.push(`Précision : ± ${pt.accuracy} m (moyenne de ${pt.samples} mesure${pt.samples > 1 ? 's' : ''})`);
        if (pt.lowAccuracy) lines.push('\n⚠ Point forcé avec un signal GPS faible');
        Alert.alert(`Point ${index + 1}`, lines.join('\n'), [
            { text: 'Fermer', style: 'cancel' },
            { text: 'Supprimer', style: 'destructive', onPress: () => deletePoint(index) },
        ]);
    };

    const proposeReorder = () => {
        Alert.alert(
            'Les côtés se croisent',
            "Les points n'ont probablement pas été pris dans l'ordre du contour : la superficie sera fausse.\n\n" +
            "« Réordonner » trie les points autour du centre de la parcelle (adapté aux formes simples). " +
            'Sinon, corrigez les points en mode révision.',
            [
                { text: 'Laisser tel quel', style: 'cancel' },
                { text: 'Réordonner', onPress: () => applyPoints(sortByAngle(pointsRef.current)) },
            ],
        );
    };

    const linkPolygon = () => {
        if (pointsRef.current.length < 3) {
            Alert.alert('Points insuffisants', 'Relevez au moins 3 angles de la parcelle avant de les relier.');
            return;
        }
        applyMode(false, true);
        runInMap('fitParcel();');
        if (isSelfIntersecting(pointsRef.current)) proposeReorder();
    };

    const goToReviewMode = () => {
        if (pointsRef.current.length < 3) { Alert.alert('Insuffisant', 'Ajoutez au moins 3 points.'); return; }
        applyMode(true, true);
    };

    const validate = () => {
        const pts = pointsRef.current;
        if (pts.length < 3) { Alert.alert('Insuffisant', 'Il faut au moins 3 points.'); return; }
        if (isSelfIntersecting(pts)) {
            Alert.alert('Tracé incohérent', 'Les côtés de la parcelle se croisent : la superficie calculée sera fausse. Valider quand même ?', [
                { text: 'Corriger', style: 'cancel' },
                { text: 'Valider', style: 'destructive', onPress: () => onValidate(pts) },
            ]);
            return;
        }
        onValidate(pts);
    };

    const handleMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'pointTapped') showPointDetails(data.index);
            if (data.type === 'pointMoved') movePoint(data.index, data.lat, data.lng);
        } catch { /* message non JSON : ignoré */ }
    };

    // ── Rendu ────────────────────────────────────────────────
    const area = points.length >= 3 ? polygonAreaHectares(points) : 0;
    const perimeter = perimeterMeters(points, points.length >= 3);
    const quality = gpsQuality(gpsFix?.accuracy);
    const crossing = reviewMode && isSelfIntersecting(points);

    return (
        <Modal
            visible={visible}
            animationType="fade"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={handleBack}
        >
            <View style={[styles.container, { paddingBottom: insets.bottom }]}>
                <View style={[styles.header, { paddingTop: Math.max(insets.top, 24) + 8 }]}>
                    <TouchableOpacity style={styles.headerBack} onPress={handleBack} hitSlop={10}>
                        <MaterialCommunityIcons name="arrow-left" size={24} color="#111" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>
                        {reviewMode ? 'Vérification du tracé' : 'Tracer la parcelle'}
                    </Text>
                    <View style={[styles.headerBadge, reviewMode && { backgroundColor: '#FF6F00' }]}>
                        <Text style={styles.headerBadgeText}>{points.length} pts</Text>
                    </View>
                </View>

                <View style={styles.mapWrap}>
                    {mapHTML ? (
                        <WebView
                            ref={webViewRef}
                            source={mapSource}
                            style={styles.map}
                            onMessage={handleMessage}
                            onLoadEnd={syncMap}
                            javaScriptEnabled
                            domStorageEnabled
                            originWhitelist={['*']}
                            scrollEnabled={false}
                            mixedContentMode="always"
                        />
                    ) : (
                        <View style={styles.mapLoading}>
                            <ActivityIndicator size="large" color={COLORS.identification} />
                        </View>
                    )}

                    {/* Superficie + qualité GPS */}
                    <View style={styles.statsCard}>
                        <Text style={styles.areaValue}>
                            {area.toFixed(4)} <Text style={styles.areaUnit}>ha</Text>
                        </Text>
                        <Text style={styles.statsSub}>
                            {points.length} point(s){points.length >= 2 ? ` · périmètre ${formatMeters(perimeter)}` : ''}
                        </Text>
                        <View style={styles.gpsRow}>
                            <View style={[styles.gpsDot, { backgroundColor: quality.color }]} />
                            <Text style={[styles.gpsText, { color: quality.color }]} numberOfLines={1}>
                                {gpsFix ? `GPS ± ${gpsFix.accuracy.toFixed(1)} m · ${quality.label}` : quality.label}
                            </Text>
                        </View>
                    </View>

                    {/* Outils carte */}
                    <View style={styles.sideTools}>
                        <TouchableOpacity style={styles.toolBtn} onPress={centerOnUser}>
                            <MaterialCommunityIcons name="crosshairs-gps" size={22} color="#111" />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.toolBtn} onPress={toggleMapStyle}>
                            <MaterialCommunityIcons name={mapStyle === 'satellite' ? 'map-outline' : 'satellite-variant'} size={22} color="#111" />
                        </TouchableOpacity>
                        {!reviewMode && points.length > 0 && (
                            <TouchableOpacity style={styles.toolBtn} onPress={undoLastPoint} disabled={capturing}>
                                <MaterialCommunityIcons name="undo-variant" size={22} color={capturing ? '#BDBDBD' : '#111'} />
                            </TouchableOpacity>
                        )}
                    </View>

                    {capturing && (
                        <View style={styles.captureBanner}>
                            <Text style={styles.captureTitle}>
                                Mesure en cours… {captureCount}/{GPS.SAMPLES_PER_POINT}
                            </Text>
                            <Text style={styles.captureHint}>Restez immobile sur l'angle de la parcelle</Text>
                            <View style={styles.captureTrack}>
                                <View style={[styles.captureFill, { width: `${(captureCount / GPS.SAMPLES_PER_POINT) * 100}%` }]} />
                            </View>
                            <TouchableOpacity onPress={cancelCapture} hitSlop={8}>
                                <Text style={styles.captureCancel}>Annuler la mesure</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {!reviewMode && (
                        <View style={styles.controls}>
                            <TouchableOpacity
                                style={[styles.actionBtn, capturing && styles.actionBtnBusy]}
                                onPress={startCapture}
                                disabled={capturing}
                            >
                                {capturing
                                    ? <ActivityIndicator color="#fff" size="small" style={{ height: 28 }} />
                                    : <MaterialCommunityIcons name="plus-circle" size={28} color="#fff" />}
                                <Text style={styles.actionText}>{capturing ? `${captureCount}/${GPS.SAMPLES_PER_POINT}` : 'Point GPS'}</Text>
                            </TouchableOpacity>
                            {points.length >= 3 && !linked && (
                                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#27AE60' }]} onPress={linkPolygon} disabled={capturing}>
                                    <MaterialCommunityIcons name="vector-polygon" size={28} color="#fff" />
                                    <Text style={styles.actionText}>Relier</Text>
                                </TouchableOpacity>
                            )}
                            {linked && (
                                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#FF6F00' }]} onPress={goToReviewMode} disabled={capturing}>
                                    <MaterialCommunityIcons name="eye-outline" size={28} color="#fff" />
                                    <Text style={styles.actionText}>Réviser</Text>
                                </TouchableOpacity>
                            )}
                            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: COLORS.error }]} onPress={confirmCancel}>
                                <MaterialCommunityIcons name="close-circle" size={28} color="#fff" />
                                <Text style={styles.actionText}>Annuler</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {reviewMode && (
                        <View style={styles.reviewPanel}>
                            {crossing ? (
                                <TouchableOpacity style={styles.warnBox} onPress={proposeReorder}>
                                    <MaterialCommunityIcons name="alert" size={18} color="#B71C1C" />
                                    <Text style={styles.warnText}>Les côtés se croisent : vérifiez l'ordre des points (appuyez ici)</Text>
                                </TouchableOpacity>
                            ) : (
                                <View style={styles.reviewInfo}>
                                    <MaterialCommunityIcons name="information-outline" size={16} color="#666" />
                                    <Text style={styles.reviewInfoText}>
                                        Touchez un point pour voir sa précision ou le supprimer. Maintenez-le pour le déplacer.
                                    </Text>
                                </View>
                            )}
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pointsList}>
                                {points.map((pt, i) => (
                                    <TouchableOpacity
                                        key={i}
                                        style={[styles.pointChip, { backgroundColor: pointColor(pt, i) }]}
                                        onPress={() => showPointDetails(i)}
                                    >
                                        <Text style={styles.pointChipText}>{i + 1}</Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                            <View style={styles.legend}>
                                <LegendDot color="#2E7D32" label="Départ" />
                                <LegendDot color="#1976D2" label="GPS" />
                                <LegendDot color="#8E24AA" label="Déplacé" />
                                <LegendDot color="#D32F2F" label="Signal faible" />
                            </View>
                            <View style={styles.reviewBtns}>
                                <TouchableOpacity style={styles.reviewBtnModifier} onPress={() => applyMode(false, true)}>
                                    <MaterialCommunityIcons name="pencil" size={20} color="#111" />
                                    <Text style={styles.reviewBtnModifierText}>Modifier</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.reviewBtnValider} onPress={validate}>
                                    <MaterialCommunityIcons name="check-circle" size={20} color="#fff" />
                                    <Text style={styles.reviewBtnValiderText}>Valider ce tracé</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                </View>
            </View>
        </Modal>
    );
}

const LegendDot = ({ color, label }) => (
    <View style={styles.legendItem}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <Text style={styles.legendText}>{label}</Text>
    </View>
);

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#fff' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#fff', elevation: 3, zIndex: 2 },
    headerBack: { padding: 4, marginRight: 10 },
    headerTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: '#111' },
    headerBadge: { backgroundColor: COLORS.identification, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
    headerBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },

    mapWrap: { flex: 1 },
    map: { flex: 1 },
    mapLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ECEFF1' },

    statsCard: { position: 'absolute', top: 10, left: 10, right: 58, backgroundColor: 'rgba(255,255,255,0.95)', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, elevation: 4 },
    areaValue: { fontSize: 22, fontWeight: '900', color: COLORS.identification },
    areaUnit: { fontSize: 14, fontWeight: '700' },
    statsSub: { fontSize: 12, color: '#555', marginTop: 1 },
    gpsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 },
    gpsDot: { width: 10, height: 10, borderRadius: 5 },
    gpsText: { flex: 1, fontSize: 12, fontWeight: '700' },

    sideTools: { position: 'absolute', top: 90, right: 10, gap: 10 },
    toolBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center', elevation: 4 },

    captureBanner: { position: 'absolute', left: 20, right: 20, bottom: 140, backgroundColor: 'rgba(17,17,17,0.88)', borderRadius: 14, padding: 14, alignItems: 'center' },
    captureTitle: { color: '#fff', fontWeight: '800', fontSize: 15 },
    captureHint: { color: '#ddd', fontSize: 12, marginTop: 2 },
    captureTrack: { width: '100%', height: 6, backgroundColor: 'rgba(255,255,255,0.25)', borderRadius: 3, marginTop: 10, overflow: 'hidden' },
    captureFill: { height: '100%', backgroundColor: '#4CAF50', borderRadius: 3 },
    captureCancel: { color: '#FFAB91', fontWeight: '700', fontSize: 13, marginTop: 10 },

    controls: { position: 'absolute', bottom: 34, left: 12, right: 12, flexDirection: 'row', justifyContent: 'center', gap: 10 },
    actionBtn: { flex: 1, maxWidth: 130, backgroundColor: COLORS.identification, paddingVertical: 12, borderRadius: 18, alignItems: 'center', elevation: 5 },
    actionBtnBusy: { backgroundColor: '#1565C0' },
    actionText: { color: '#fff', fontWeight: '800', fontSize: 12, marginTop: 4 },

    reviewPanel: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, elevation: 10 },
    reviewInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
    reviewInfoText: { fontSize: 12, color: '#666', flex: 1 },
    warnBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFEBEE', borderRadius: 10, padding: 10, marginBottom: 12 },
    warnText: { flex: 1, fontSize: 12, color: '#B71C1C', fontWeight: '700' },
    pointsList: { marginBottom: 10 },
    pointChip: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: 8, elevation: 2 },
    pointChipText: { color: '#fff', fontWeight: '900', fontSize: 13 },
    legend: { flexDirection: 'row', gap: 14, marginBottom: 12 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    legendText: { fontSize: 11, color: '#666' },
    reviewBtns: { flexDirection: 'row', gap: 12 },
    reviewBtnModifier: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F0F0F0', borderRadius: 14, padding: 14, gap: 6 },
    reviewBtnModifierText: { fontWeight: '800', color: '#111', fontSize: 15 },
    reviewBtnValider: { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1565C0', borderRadius: 14, padding: 14, gap: 6 },
    reviewBtnValiderText: { fontWeight: '800', color: '#fff', fontSize: 15 },
});
