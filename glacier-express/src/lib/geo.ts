export type LngLat = [number, number];

const RAD = Math.PI / 180;
export const EARTH_R = 6371008.8;

export function haversine(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Smallest signed difference a - b in degrees, in the range -180..180. */
export function angleDiff(a: number, b: number): number {
  return ((((a - b) % 360) + 540) % 360) - 180;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(a: number, b: number, t: number): number {
  return (a + angleDiff(b, a) * t + 360) % 360;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Projects p onto segment a-b on a local flat plane. Returns the parameter t (0..1) and distance in metres. */
export function projectOnSegment(p: LngLat, a: LngLat, b: LngLat): { t: number; dist: number } {
  const k = Math.cos(a[1] * RAD) * RAD * EARTH_R;
  const m = RAD * EARTH_R;
  const bx = (b[0] - a[0]) * k;
  const by = (b[1] - a[1]) * m;
  const px = (p[0] - a[0]) * k;
  const py = (p[1] - a[1]) * m;
  const len2 = bx * bx + by * by;
  const t = len2 === 0 ? 0 : clamp((px * bx + py * by) / len2, 0, 1);
  return { t, dist: Math.hypot(px - bx * t, py - by * t) };
}

/** Moves a point by a distance (m) along a bearing (deg). */
export function destination(p: LngLat, brg: number, dist: number): LngLat {
  const d = dist / EARTH_R;
  const lat1 = p[1] * RAD;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brg * RAD));
  const lng2 = p[0] * RAD + Math.atan2(Math.sin(brg * RAD) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [lng2 / RAD, lat2 / RAD];
}
