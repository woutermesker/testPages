import { angleDiff, clamp, lerp, type LngLat } from './geo';
import { remapKm, type Route } from './route';

export interface Fix {
  lng: number;
  lat: number;
  acc: number; // metres
  alt?: number | null;
  heading?: number | null; // degrees
  speed?: number | null; // m/s
  t: number; // ms epoch
}

export interface Match {
  status: 'confirmed' | 'offroute' | 'poor';
  km: number | null;
  dist: number; // metres from the track
}

/**
 * Snaps GPS fixes to the railway. Because the train passes the Reichenau to Chur section twice
 * (it reverses at Chur), a location alone is ambiguous: the matcher keeps the pass that fits the
 * progress seen so far, the direction of travel and, when available, the GPS heading.
 */
export class Matcher {
  km: number | null = null;
  t = 0;
  dir: 1 | -1;
  speed = 0; // km/h along the track, always positive
  private trend = 0;

  constructor(private route: Route, dir: 1 | -1) {
    this.dir = dir;
  }

  setRoute(route: Route) {
    if (this.km != null) this.km = remapKm(this.route, route, this.km);
    this.route = route;
  }

  reset(dir: 1 | -1) {
    this.km = null;
    this.speed = 0;
    this.trend = 0;
    this.dir = dir;
  }

  update(fix: Fix): Match {
    const p: LngLat = [fix.lng, fix.lat];
    if (fix.acc > 250) return { status: 'poor', km: this.km, dist: NaN };
    // The built-in track is only approximate, so it needs a much wider search corridor.
    const approx = this.route.source === 'bundled';
    const radius = approx ? 2500 : clamp(fix.acc * 2.5, 120, 700);
    const cands = this.route.project(p, radius);
    if (!cands.length) return { status: 'offroute', km: this.km, dist: this.route.distanceTo(p) };
    const dt = this.km != null ? Math.max(0, (fix.t - this.t) / 1000) : 0;
    const gpsV = fix.speed != null && fix.speed >= 0 ? fix.speed * 3.6 : null;
    const v = gpsV ?? this.speed;
    const headingOk = fix.heading != null && !isNaN(fix.heading) && (fix.speed ?? 0) > 2;
    let best = cands[0];
    let bestScore = Infinity;
    for (const c of cands) {
      let s = c.dist / (approx ? 400 : Math.max(15, fix.acc));
      if (this.km != null) {
        const reach = 0.15 + (110 * dt) / 3600;
        const dk = c.km - this.km;
        const expected = this.km + (this.dir * v * dt) / 3600;
        if (Math.abs(dk) > reach) s += 4 + (Math.abs(dk) - reach) * 2;
        else s += (Math.abs(c.km - expected) / Math.max(0.05, reach)) * 0.5;
        if (dk * this.dir < -0.08) s += 1.5;
      } else {
        s += (this.dir === 1 ? c.km : this.route.total - c.km) * 1e-4;
      }
      if (headingOk) {
        const rb = (this.route.at(c.km).bearing + (this.dir === 1 ? 0 : 180)) % 360;
        if (Math.abs(angleDiff(rb, fix.heading!)) > 100) s += this.km != null ? 1 : 2;
      }
      if (s < bestScore) {
        bestScore = s;
        best = c;
      }
    }
    if (this.km != null && dt > 0.5) {
      const dk = best.km - this.km;
      const inst = (Math.abs(dk) / dt) * 3600;
      this.speed = gpsV ?? lerp(this.speed, clamp(inst, 0, 130), 0.35);
      if (Math.abs(dk) > 0.012) {
        this.trend = clamp(this.trend + Math.sign(dk), -6, 6);
        if (this.trend <= -4 && this.dir === 1) this.dir = -1;
        else if (this.trend >= 4 && this.dir === -1) this.dir = 1;
      }
    } else if (gpsV != null) this.speed = gpsV;
    this.km = best.km;
    this.t = fix.t;
    return { status: 'confirmed', km: best.km, dist: best.dist };
  }
}
