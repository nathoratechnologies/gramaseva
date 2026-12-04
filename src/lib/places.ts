import { km } from './util';

// Schools, hospitals, offices, stations and stops of all Kerala, from OpenStreetMap (free).
// The files in public/places/ are made by scripts/fetch-places.mjs.
export type PlaceKind = 'hospital' | 'school' | 'office' | 'bus' | 'boat' | 'train';
export interface NearPlace { lat: number; lng: number; en: string; ml: string; phone: string; km: number; code?: string }
type Row = [PlaceKind, number, number, string?, string?, string?, string?];

const TILE = 0.2; // degrees; keep in step with scripts/fetch-places.mjs
const files = new Map<string, Promise<Row[]>>();

function file(name: string): Promise<Row[]> {
  let p = files.get(name);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}places/${name}.json`).then((r) => {
      if (r.status === 404) return []; // sea, or outside Kerala
      if (!r.ok) throw new Error('places ' + r.status);
      return r.json() as Promise<Row[]>;
    });
    files.set(name, p);
    p.catch(() => files.delete(name));
  }
  return p;
}

export async function nearbyPlaces(kind: PlaceKind, at: { lat: number; lng: number }, maxKm: number): Promise<NearPlace[]> {
  const names: string[] = [];
  if (kind === 'train') names.push('train');
  else {
    const dLat = maxKm / 110, dLng = maxKm / 107, t = (n: number) => Math.floor(n / TILE);
    for (let a = t(at.lat - dLat); a <= t(at.lat + dLat); a++) for (let b = t(at.lng - dLng); b <= t(at.lng + dLng); b++) names.push(`${a}_${b}`);
  }
  const rows = (await Promise.all(names.map(file))).flat();
  return rows.filter((r) => r[0] === kind)
    .map(([, lat, lng, en = '', ml = '', phone = '', code]) => ({ lat, lng, en, ml, phone, code, km: km(at, { lat, lng }) }))
    .filter((p) => p.km <= maxKm)
    .sort((a, b) => a.km - b.km);
}
