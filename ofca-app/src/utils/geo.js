// ─────────────────────────────────────────────────────────────
// Outils géodésiques pour le levé GPS des parcelles
// Toutes les coordonnées sont en WGS84 : { latitude, longitude }
// ─────────────────────────────────────────────────────────────

const EARTH_RADIUS_M = 6378137; // Rayon équatorial WGS84
const toRad = (deg) => (deg * Math.PI) / 180;

/** Distance (m) entre deux points — formule de Haversine. */
export function distanceMeters(a, b) {
    const dLat = toRad(b.latitude - a.latitude);
    const dLng = toRad(b.longitude - a.longitude);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Superficie géodésique d'un polygone (hectares). Même méthode que Mapbox / Turf. */
export function polygonAreaHectares(coords) {
    if (!coords || coords.length < 3) return 0;
    let area = 0;
    for (let i = 0; i < coords.length; i++) {
        const p1 = coords[i];
        const p2 = coords[(i + 1) % coords.length];
        area += toRad(p2.longitude - p1.longitude) *
            (2 + Math.sin(toRad(p1.latitude)) + Math.sin(toRad(p2.latitude)));
    }
    return Math.abs((area * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2) / 10000;
}

/** Périmètre (m). `closed` : inclure le segment dernier → premier point. */
export function perimeterMeters(coords, closed = true) {
    if (!coords || coords.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < coords.length - 1; i++) total += distanceMeters(coords[i], coords[i + 1]);
    if (closed && coords.length >= 3) total += distanceMeters(coords[coords.length - 1], coords[0]);
    return total;
}

// Projection locale (m) autour d'une origine — suffisante à l'échelle d'une parcelle.
function toLocalXY(p, origin) {
    const cosLat = Math.cos(toRad(origin.latitude));
    return {
        x: toRad(p.longitude - origin.longitude) * EARTH_RADIUS_M * cosLat,
        y: toRad(p.latitude - origin.latitude) * EARTH_RADIUS_M,
    };
}

function segmentsCross(a, b, c, d) {
    const cross = (o, p, q) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
    const d1 = cross(c, d, a), d2 = cross(c, d, b);
    const d3 = cross(a, b, c), d4 = cross(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Vrai si le contour fermé se croise lui-même (points pris dans le mauvais ordre). */
export function isSelfIntersecting(coords) {
    const n = coords?.length ?? 0;
    if (n < 4) return false;
    const pts = coords.map((p) => toLocalXY(p, coords[0]));
    for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        for (let j = i + 1; j < n; j++) {
            // Ignorer les segments adjacents (ils partagent un sommet)
            if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
            if (segmentsCross(a, b, pts[j], pts[(j + 1) % n])) return true;
        }
    }
    return false;
}

/** Réordonne les points par angle autour du centroïde (secours si l'ordre de marche est faux). */
export function sortByAngle(coords) {
    const cx = coords.reduce((s, p) => s + p.longitude, 0) / coords.length;
    const cy = coords.reduce((s, p) => s + p.latitude, 0) / coords.length;
    return coords.slice().sort((a, b) =>
        Math.atan2(a.latitude - cy, a.longitude - cx) - Math.atan2(b.latitude - cy, b.longitude - cx));
}

function weightedMean(fixes) {
    let sw = 0, lat = 0, lng = 0;
    for (const f of fixes) {
        const w = 1 / Math.max(f.accuracy, 0.5) ** 2;
        sw += w; lat += f.latitude * w; lng += f.longitude * w;
    }
    return { latitude: lat / sw, longitude: lng / sw };
}

function median(values) {
    const s = values.slice().sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Moyenne pondérée de plusieurs mesures GPS (poids = 1 / précision²),
 * avec rejet des mesures aberrantes.
 * @param fixes [{ latitude, longitude, accuracy }]
 * @returns { latitude, longitude, accuracy, samples }
 */
export function averageFixes(fixes) {
    if (!fixes || fixes.length === 0) return null;
    let kept = fixes;
    if (fixes.length >= 3) {
        const mean = weightedMean(fixes);
        const dists = fixes.map((f) => distanceMeters(f, mean));
        const limit = Math.max(1.5, 2.5 * median(dists));
        const filtered = fixes.filter((_, i) => dists[i] <= limit);
        if (filtered.length >= 3) kept = filtered;
    }
    const pos = weightedMean(kept);
    return {
        latitude: Number(pos.latitude.toFixed(7)),
        longitude: Number(pos.longitude.toFixed(7)),
        // Précision annoncée = médiane des mesures retenues (estimation prudente :
        // les erreurs GPS successives sont corrélées, la moyenne ne les annule pas toutes).
        accuracy: Number(median(kept.map((f) => f.accuracy)).toFixed(1)),
        samples: kept.length,
    };
}
