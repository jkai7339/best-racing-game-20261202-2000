// The circuit: a closed Catmull-Rom spline through the control points in
// config, sampled into a dense centreline. Everything that needs to know
// where the road is — physics, AI, laps, the minimap — asks this module.
import { TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK.points;
  const n = pts.length;
  const count = TRACK.samples;
  const centre = [];
  const perSegment = count / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const steps = Math.round(perSegment);
    for (let s = 0; s < steps; s += 1) {
      centre.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Tangent and curvature at every sample, from its neighbours.
  const tangent = [];
  const curvature = [];
  const total = centre.length;
  let length = 0;
  for (let i = 0; i < total; i += 1) {
    const a = centre[(i - 1 + total) % total];
    const b = centre[(i + 1) % total];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangent.push([dx / len, dy / len]);
    length += len / 2;
  }
  for (let i = 0; i < total; i += 1) {
    const a = Math.atan2(tangent[(i + 1) % total][1], tangent[(i + 1) % total][0]);
    const b = Math.atan2(tangent[(i - 1 + total) % total][1], tangent[(i - 1 + total) % total][0]);
    let turn = a - b;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curvature.push(Math.abs(turn));
  }
  // Cumulative distance along the centreline, in metres.
  const dist = [0];
  for (let i = 1; i < total; i += 1) {
    dist.push(dist[i - 1] + Math.hypot(centre[i][0] - centre[i - 1][0], centre[i][1] - centre[i - 1][1]));
  }
  const lapLength = dist[total - 1] + Math.hypot(centre[0][0] - centre[total - 1][0], centre[0][1] - centre[total - 1][1]);

  // Bounding box, for the minimap and for scattering scenery.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of centre) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  return {
    centre,
    tangent,
    curvature,
    dist,
    total,
    lapLength,
    halfWidth: TRACK.halfWidth,
    bounds: { minX, minY, maxX, maxY },
  };
}

/** Index of the centreline sample nearest (x, y), searching a window around `hint`. */
export function nearestIndex(track, x, y, hint) {
  const total = track.total;
  let best = hint;
  let bestDist = Infinity;
  const window = 48;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + total) % total;
    const dx = track.centre[i][0] - x;
    const dy = track.centre[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/** Signed lateral offset from the centreline at sample `i`: positive is left of travel. */
export function lateralOffset(track, i, x, y) {
  const t = track.tangent[i];
  const dx = x - track.centre[i][0];
  const dy = y - track.centre[i][1];
  return dx * -t[1] + dy * t[0];
}

/** How sharply the road bends `ahead` metres past sample `i` (0 = straight). */
export function bendAhead(track, i, aheadMetres) {
  const total = track.total;
  const stepLen = track.lapLength / total;
  const steps = Math.max(1, Math.round(aheadMetres / stepLen));
  let bend = 0;
  for (let s = 1; s <= steps; s += 1) bend = Math.max(bend, track.curvature[(i + s) % total]);
  return bend;
}

/** The point `ahead` metres past sample `i`, plus an optional lateral shift. */
export function pointAhead(track, i, aheadMetres, lateral) {
  const total = track.total;
  const stepLen = track.lapLength / total;
  const j = (i + Math.round(aheadMetres / stepLen) + total) % total;
  const t = track.tangent[j];
  const c = track.centre[j];
  return [c[0] + -t[1] * lateral, c[1] + t[0] * lateral];
}
