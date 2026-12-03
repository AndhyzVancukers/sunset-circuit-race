// Sunset Circuit — the track itself: a closed loop sampled from a Catmull-Rom
// spline through hand-placed control points. Its one job is to answer, for any
// point on the canvas, where the road is: the nearest sample on the centreline,
// how far along the lap that is, and which way the road points there.

export const TRACK_WIDTH = 92;
export const HALF_WIDTH = TRACK_WIDTH / 2;

// The loop, driven clockwise from the start line mid-way along the long
// bottom straight (so the whole grid sits on straight road behind the line):
// bottom straight -> right side climbs -> tight hairpin at the top right ->
// an S-chicane across the top -> top straight -> left side drops back down.
const CONTROL = [
  [620, 600], [1020, 600],
  [1130, 570], [1180, 480], [1170, 380],
  [1100, 290], [1000, 250],
  [920, 255], [870, 305], [800, 250],
  [690, 205], [540, 185],
  [400, 205], [290, 270],
  [200, 360], [165, 470], [175, 555],
  [220, 600],
];

const SAMPLES_PER_SEGMENT = 26;

/** Tiny deterministic PRNG so the scenery is the same every run. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Sample the spline into evenly spaced centreline points with lengths, angles and curvature. */
export function buildTrack() {
  const n = CONTROL.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = raw.length;
  const cum = new Float64Array(count + 1);
  const angles = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    angles[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const total = cum[count];
  // Curvature (radians per pixel) from the change of tangent over one step.
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    let d = angles[(i + 1) % count] - angles[i];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curvature[i] = Math.abs(d) / Math.max(1, cum[i + 1] - cum[i]);
  }
  const track = { points: raw, count, cum, angles, curvature, total };
  track.ds = total / count;
  return track;
}

/** Index of the sample nearest (x, y), searching a window around `hint` (wraps). */
export function nearestSample(track, x, y, hint) {
  const { points, count } = track;
  const window = 48;
  let best = hint ?? 0;
  let bestD = Infinity;
  if (hint === undefined || hint === null) {
    for (let i = 0; i < count; i += 1) {
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + count) % count;
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

/** Centreline point + heading at arc length `s` (wraps around the lap). */
export function pointAt(track, s) {
  const { points, cum, angles, count, total } = track;
  let wrapped = s % total;
  if (wrapped < 0) wrapped += total;
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < wrapped) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, count - 1);
  const segLen = Math.max(1, cum[i + 1] - cum[i]);
  const f = Math.min(1, Math.max(0, (wrapped - cum[i]) / segLen));
  const a = points[i];
  const b = points[(i + 1) % count];
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, angle: angles[i], index: i };
}

/** Signed arc-length step between two sample indices, wrapped to half a lap. */
export function indexDelta(track, from, to) {
  const { cum, count, total } = track;
  let d = cum[to] - cum[from];
  if (d > total / 2) d -= total;
  if (d < -total / 2) d += total;
  return d;
}

/** Distance from (x, y) to the centreline, using the nearest sample. */
export function distanceToCentre(track, x, y, hint) {
  const i = nearestSample(track, x, y, hint);
  const dx = track.points[i][0] - x;
  const dy = track.points[i][1] - y;
  return { index: i, dist: Math.hypot(dx, dy) };
}

/** Static scenery: trees kept well off the road, and a grandstand on the main straight. */
export function buildDecor(track) {
  const rng = mulberry32(20261202);
  const trees = [];
  let guard = 0;
  while (trees.length < 30 && guard < 600) {
    guard += 1;
    const x = 40 + rng() * 1200;
    const y = 40 + rng() * 640;
    const { dist } = distanceToCentre(track, x, y, undefined);
    if (dist > HALF_WIDTH + 58) trees.push({ x, y, r: 13 + rng() * 12, shade: rng() });
  }
  const stands = [
    { x: 330, y: 648, w: 620, h: 52 },
    { x: 950, y: 120, w: 180, h: 40 },
  ];
  return { trees, stands };
}
