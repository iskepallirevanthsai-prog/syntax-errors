import {
  addMinutesToTime,
  calculateDistanceKm,
  computeStopTimesFromOrigin,
  estimateHopMinutes,
} from './formatters';

const multiRouteCache = new Map();

const PREVIEW_PALETTE = [
  '#16A34A', // Green (Easiest / Recommended)
  '#2563EB', // Blue (Primary / Alternative)
  '#7C3AED', // Purple (Alternative #2)
  '#D97706', // Amber (Current / Baseline)
];

function validCoord(pt) {
  const lat = Number(pt?.latitude ?? pt?.[0]);
  const lng = Number(pt?.longitude ?? pt?.[1]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

/**
 * Compute straight-line route distance and campus backtracking penalty (in km).
 */
export function computeRouteMetrics(stops = [], campus = null) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return { totalKm: 0, backtrackKm: 0 };
  }

  const campusPt = validCoord(campus);
  let totalKm = 0;
  let backtrackKm = 0;

  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = validCoord(stops[i]);
    const b = validCoord(stops[i + 1]);
    if (!a || !b) continue;
    const hop = calculateDistanceKm(a.lat, a.lng, b.lat, b.lng);
    if (Number.isFinite(hop)) totalKm += hop;

    if (campusPt) {
      const distA = calculateDistanceKm(a.lat, a.lng, campusPt.lat, campusPt.lng);
      const distB = calculateDistanceKm(b.lat, b.lng, campusPt.lat, campusPt.lng);
      if (Number.isFinite(distA) && Number.isFinite(distB) && distB > distA) {
        backtrackKm += distB - distA;
      }
    }
  }

  if (campusPt) {
    const last = validCoord(stops[stops.length - 1]);
    if (last) {
      const toCampus = calculateDistanceKm(last.lat, last.lng, campusPt.lat, campusPt.lng);
      if (Number.isFinite(toCampus)) totalKm += toCampus;
    }
  }

  return {
    totalKm: Number(totalKm.toFixed(2)),
    backtrackKm: Number(backtrackKm.toFixed(2)),
  };
}

function sequenceScore(stops, campus) {
  const { totalKm, backtrackKm } = computeRouteMetrics(stops, campus);
  return totalKm + backtrackKm * 0.15;
}

/**
 * 2-Opt local edge-swap optimization ending at a fixed campus destination.
 */
export function runTwoOptWithCampus(stops = [], campus = null, anchorFirst = false) {
  if (!Array.isArray(stops) || stops.length <= 2) return [...(stops || [])];
  let best = [...stops];
  let bestCost = sequenceScore(best, campus);
  const startIdx = anchorFirst ? 1 : 0;
  let improved = true;
  let passes = 0;

  while (improved && passes < 40) {
    improved = false;
    passes += 1;
    for (let i = startIdx; i < best.length - 1; i += 1) {
      for (let j = i + 1; j < best.length; j += 1) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, j + 1).reverse(),
          ...best.slice(j + 1),
        ];
        const cost = sequenceScore(candidate, campus);
        if (cost + 1e-4 < bestCost) {
          best = candidate;
          bestCost = cost;
          improved = true;
        }
      }
    }
  }

  return best.map((s, idx) => ({ ...s, order: idx + 1 }));
}

function buildGreedyTowardCampus(pool = [], startStop, campus = null) {
  const ordered = [startStop];
  const remaining = pool.filter((s) => s !== startStop);
  const campusPt = validCoord(campus);

  while (remaining.length > 0) {
    const curr = ordered[ordered.length - 1];
    const currPt = validCoord(curr);
    const currToCampus =
      currPt && campusPt
        ? calculateDistanceKm(currPt.lat, currPt.lng, campusPt.lat, campusPt.lng)
        : 0;

    let bestIdx = 0;
    let bestStepCost = Infinity;

    remaining.forEach((cand, idx) => {
      const candPt = validCoord(cand);
      if (!currPt || !candPt) return;
      const hop = calculateDistanceKm(currPt.lat, currPt.lng, candPt.lat, candPt.lng);
      let penalty = 0;
      if (campusPt) {
        const candToCampus = calculateDistanceKm(candPt.lat, candPt.lng, campusPt.lat, campusPt.lng);
        if (candToCampus > currToCampus) {
          penalty = (candToCampus - currToCampus) * 0.2;
        }
      }
      const stepCost = hop + penalty;
      if (stepCost < bestStepCost) {
        bestStepCost = stepCost;
        bestIdx = idx;
      }
    });

    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }

  return ordered;
}

/**
 * Algorithm 1: Starts from the stop farthest from campus and sweeps inward with 2-Opt.
 */
export function optimizeStopsInwardSweep(stops = [], campus = null) {
  if (!Array.isArray(stops) || stops.length <= 1) return [...(stops || [])];
  const campusPt = validCoord(campus);

  let startStop = stops[0];
  if (campusPt) {
    let maxDist = -1;
    stops.forEach((s) => {
      const pt = validCoord(s);
      if (!pt) return;
      const d = calculateDistanceKm(pt.lat, pt.lng, campusPt.lat, campusPt.lng);
      if (Number.isFinite(d) && d > maxDist) {
        maxDist = d;
        startStop = s;
      }
    });
  }

  const greedy = buildGreedyTowardCampus(stops, startStop, campus);
  return runTwoOptWithCampus(greedy, campus, false);
}

/**
 * Algorithm 2: Keeps Stop #1 fixed as starting point and optimizes remaining stops + 2-Opt.
 */
export function optimizeStopsAnchorFirst(stops = [], campus = null) {
  if (!Array.isArray(stops) || stops.length <= 2) return [...(stops || [])];
  const greedy = buildGreedyTowardCampus(stops, stops[0], campus);
  return runTwoOptWithCampus(greedy, campus, true);
}

function buildStopsWithRoadTiming(stops = [], departureTime = '07:15', legDurationsMin = null) {
  if (!Array.isArray(legDurationsMin) || legDurationsMin.length === 0) {
    return computeStopTimesFromOrigin(departureTime, stops);
  }

  let runningTime = departureTime || '07:15';
  return stops.map((stop, idx) => {
    if (idx === 0) {
      return { ...stop, order: 1, scheduledTime: runningTime };
    }
    const legMins = Number.isFinite(legDurationsMin[idx - 1])
      ? legDurationsMin[idx - 1]
      : estimateHopMinutes(
          Number(stops[idx - 1].latitude),
          Number(stops[idx - 1].longitude),
          Number(stop.latitude),
          Number(stop.longitude)
        );
    runningTime = addMinutesToTime(runningTime, legMins);
    return {
      ...stop,
      order: idx + 1,
      scheduledTime: runningTime,
    };
  });
}

function extractViaRoadNames(osrmRoute) {
  const names = [];
  (osrmRoute?.legs || []).forEach((leg) => {
    (leg?.steps || []).forEach((step) => {
      const n = String(step?.name || '').trim();
      if (n && n !== '-' && names[names.length - 1] !== n && !names.includes(n)) {
        names.push(n);
      }
    });
  });
  return names.slice(0, 3).join(' → ');
}

/**
 * Query free public OSRM API for up to 3 alternative road routes + leg durations + street names.
 */
export async function fetchOsrmRouteAlternatives(waypoints = [], { alternatives = 3 } = {}) {
  const validPts = (waypoints || [])
    .map(validCoord)
    .filter(Boolean);

  if (validPts.length < 2) {
    return [];
  }

  const cacheKey = `${alternatives}|${validPts
    .map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join(';')}`;

  if (multiRouteCache.has(cacheKey)) {
    return multiRouteCache.get(cacheKey);
  }

  const coordsParam = validPts.map((p) => `${p.lng},${p.lat}`).join(';');
  const altParam = alternatives > 1 ? `alternatives=${alternatives}` : 'alternatives=false';
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson&steps=true&${altParam}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6500);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const rawRoutes = Array.isArray(data?.routes) ? data.routes : [];
    const parsed = rawRoutes
      .filter((r) => Array.isArray(r?.geometry?.coordinates) && r.geometry.coordinates.length >= 2)
      .slice(0, alternatives)
      .map((r) => ({
        positions: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
        distanceKm: Number((Number(r.distance || 0) / 1000).toFixed(2)),
        durationMin: Math.max(1, Math.round(Number(r.duration || 0) / 60)),
        legDurationsMin: (r.legs || []).map((leg) =>
          Math.max(2, Math.round(Number(leg.duration || 0) / 60) + 2)
        ),
        viaSummary: extractViaRoadNames(r),
        isRoadRouted: true,
      }));

    if (parsed.length > 0) {
      multiRouteCache.set(cacheKey, parsed);
    }
    return parsed;
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

function makeSequenceKey(stops = []) {
  return stops.map((s) => s.id || `${s.name}_${s.latitude}_${s.longitude}`).join('>');
}

function buildWaypointsForStops(stops = [], campus = null) {
  const pts = stops.map((s) => ({
    latitude: Number(s.latitude),
    longitude: Number(s.longitude),
  }));
  const campusPt = validCoord(campus);
  if (campusPt) {
    pts.push({ latitude: campusPt.lat, longitude: campusPt.lng });
  }
  return pts;
}

function buildFallbackCandidateMetrics(stops, campus) {
  const { totalKm } = computeRouteMetrics(stops, campus);
  // ~28 km/h avg college bus + 1.25x road factor + 2m per stop dwell
  const estimatedMin = Math.max(
    2,
    Math.round(((totalKm * 1.25) / 28) * 60) + Math.max(0, stops.length - 1) * 2
  );
  const pts = buildWaypointsForStops(stops, campus).map((p) => [p.latitude, p.longitude]);
  return {
    positions: pts,
    distanceKm: Number((totalKm * 1.25).toFixed(2)),
    durationMin: estimatedMin,
    legDurationsMin: null,
    viaSummary: 'Direct stop-to-stop estimate',
    isRoadRouted: false,
  };
}

/**
 * Automatically compute candidate bus routes (reordered easy stop sequences + OSRM real road
 * alternatives) for interactive map preview & one-click selection.
 */
export async function computeEasyRouteCandidates({
  stops = [],
  campus = null,
  departureTime = '07:15',
}) {
  if (!Array.isArray(stops) || stops.length === 0) return [];

  const originalKey = makeSequenceKey(stops);
  const inwardStops = optimizeStopsInwardSweep(stops, campus);
  const anchorStops = optimizeStopsAnchorFirst(stops, campus);

  const uniquePlans = [];
  const seenKeys = new Set();

  const registerPlan = (planStops, meta) => {
    const key = makeSequenceKey(planStops);
    if (seenKeys.has(key)) {
      const existing = uniquePlans.find((p) => p.key === key);
      if (existing && key === originalKey) {
        existing.isCurrentOrder = true;
      }
      return;
    }
    seenKeys.add(key);
    uniquePlans.push({
      key,
      stops: planStops,
      isCurrentOrder: key === originalKey,
      ...meta,
    });
  };

  registerPlan(inwardStops, {
    baseId: 'easy-inward',
    title: 'Easiest Route (Farthest-Inward + 2-Opt)',
    badge: 'Recommended',
    algorithm: 'Farthest-to-Campus Sweep + 2-Opt',
  });
  registerPlan(anchorStops, {
    baseId: 'anchor-opt',
    title: 'Optimized Order (Keep Stop #1 Fixed)',
    badge: 'Keep #1 Fixed',
    algorithm: 'Anchored Nearest-Neighbor + 2-Opt',
  });
  registerPlan(stops, {
    baseId: 'current-order',
    title: 'Current Stop Order',
    badge: 'Current Order',
    algorithm: 'Configured Stop Sequence',
  });

  // Query OSRM in parallel: fetch up to 3 physical road alternatives for the primary plan
  // and 1 optimal road path for the remaining unique sequence plans.
  const osrmResults = await Promise.all(
    uniquePlans.map((plan, idx) =>
      fetchOsrmRouteAlternatives(buildWaypointsForStops(plan.stops, campus), {
        alternatives: idx === 0 ? 3 : 1,
      })
    )
  );

  const candidates = [];

  uniquePlans.forEach((plan, planIdx) => {
    const paths = osrmResults[planIdx];
    if (paths && paths.length > 0) {
      paths.forEach((pathObj, altIdx) => {
        const isPrimaryAlt = planIdx === 0 && altIdx > 0;
        const suffix = altIdx > 0 ? `-alt-${altIdx + 1}` : '';
        candidates.push({
          id: `${plan.baseId}${suffix}`,
          title: isPrimaryAlt
            ? `Alternative Road Corridor #${altIdx + 1}`
            : plan.title,
          badge: isPrimaryAlt ? `Alt Road #${altIdx + 1}` : plan.badge,
          algorithm: isPrimaryAlt
            ? 'OSRM Multi-Path Road Alternative'
            : `${plan.algorithm} (OSRM)`,
          viaSummary: pathObj.viaSummary || 'OpenStreetMap Driving Network',
          distanceKm: pathObj.distanceKm,
          durationMin: pathObj.durationMin,
          positions: pathObj.positions,
          isRoadRouted: true,
          isCurrentOrder: plan.isCurrentOrder && altIdx === 0,
          stops: buildStopsWithRoadTiming(plan.stops, departureTime, pathObj.legDurationsMin),
        });
      });
    } else {
      const fb = buildFallbackCandidateMetrics(plan.stops, campus);
      candidates.push({
        id: plan.baseId,
        title: plan.title,
        badge: plan.badge,
        algorithm: `${plan.algorithm} (Offline Est.)`,
        viaSummary: fb.viaSummary,
        distanceKm: fb.distanceKm,
        durationMin: fb.durationMin,
        positions: fb.positions,
        isRoadRouted: false,
        isCurrentOrder: plan.isCurrentOrder,
        stops: buildStopsWithRoadTiming(plan.stops, departureTime, null),
      });
    }
  });

  // Rank candidates by shortest road distance first (easy route = least travel + least backtracking)
  const baseline = candidates.find((c) => c.isCurrentOrder) || candidates[candidates.length - 1];
  const sorted = [...candidates].sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 4);

  return sorted.map((cand, idx) => {
    const savingsKm = baseline ? Number((baseline.distanceKm - cand.distanceKm).toFixed(1)) : 0;
    const savingsMin = baseline ? Math.round(baseline.durationMin - cand.durationMin) : 0;
    return {
      ...cand,
      badge: idx === 0 && !cand.isCurrentOrder ? 'Easiest / Shortest' : cand.badge,
      color: PREVIEW_PALETTE[idx % PREVIEW_PALETTE.length],
      savingsKm: savingsKm > 0 ? savingsKm : 0,
      savingsMin: savingsMin > 0 ? savingsMin : 0,
    };
  });
}

