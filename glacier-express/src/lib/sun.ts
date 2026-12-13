// Astronomical sunrise and sunset (SunCalc method). Mountains delay the real sunrise in valleys.
const rad = Math.PI / 180;
const DAY = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;

export function sunTimes(date: Date, lat: number, lng: number): { sunrise: Date | null; sunset: Date | null } {
  const lw = -lng * rad;
  const phi = lat * rad;
  const d = date.valueOf() / DAY - 0.5 + J1970 - J2000;
  const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
  const ds = 0.0009 + lw / (2 * Math.PI) + n;
  const M = rad * (357.5291 + 0.98560028 * ds);
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + rad * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(rad * 23.4397));
  const jNoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (Math.abs(cosH) > 1) return { sunrise: null, sunset: null };
  const H = Math.acos(cosH);
  const jSet = J2000 + 0.0009 + (H + lw) / (2 * Math.PI) + n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const jRise = jNoon - (jSet - jNoon);
  const toDate = (j: number) => new Date((j + 0.5 - J1970) * DAY);
  return { sunrise: toDate(jRise), sunset: toDate(jSet) };
}
