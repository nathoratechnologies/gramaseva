import { km } from './util';

// Schools, hospitals, offices, stations and stops of all Kerala, from OpenStreetMap (free).
// The files in public/places/ are made by scripts/fetch-places.mjs.
export type PlaceKind = 'hospital' | 'school' | 'office' | 'bus' | 'boat' | 'train';
export interface NearPlace { lat: number; lng: number; en: string; ml: string; phone: string; km: number; code?: string }
type Row = [PlaceKind, number, number, string?, string?, string?, string?];

const TILE = 0.2; // degrees; keep in step with scripts/fetch-places.mjs
const files = new Map<string, Promise<unknown>>();

function file<T>(name: string, none: T): Promise<T> {
  let p = files.get(name) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}${name}.json`).then((r) => {
      if (r.status === 404) return none; // sea, or outside Kerala
      if (!r.ok) throw new Error('places ' + r.status);
      return r.json() as Promise<T>;
    });
    files.set(name, p);
    p.catch(() => files.delete(name));
  }
  return p;
}

/** The map squares within maxKm of a point. */
function squares(at: { lat: number; lng: number }, maxKm: number): string[] {
  const names: string[] = [];
  const dLat = maxKm / 110, dLng = maxKm / 107, t = (n: number) => Math.floor(n / TILE);
  for (let a = t(at.lat - dLat); a <= t(at.lat + dLat); a++) for (let b = t(at.lng - dLng); b <= t(at.lng + dLng); b++) names.push(`${a}_${b}`);
  return names;
}

// Private buses of each stop, from the RTO time sheets (files made by scripts/build-bus-times.mjs).
type BusFile = { names: [string, string?][]; stops: [number, number, number, number[][]][] };
export interface BusStop { lat: number; lng: number; en: string; ml: string; km: number; buses: { min: number; en: string; ml: string }[] }
export async function nearbyBusTimes(at: { lat: number; lng: number }, maxKm: number): Promise<BusStop[]> {
  const all = await Promise.all(squares(at, maxKm).map((n) => file<BusFile>(`buses/${n}`, { names: [], stops: [] })));
  return all.flatMap(({ names, stops }) => stops.map(([lat, lng, n, to]) => ({
    lat, lng, en: names[n][0], ml: names[n][1] ?? '', km: km(at, { lat, lng }),
    buses: to.flatMap(([p, ...mins]) => mins.map((min) => ({ min, en: names[p][0], ml: names[p][1] ?? '' }))),
  }))).filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km);
}

export async function nearbyPlaces(kind: PlaceKind, at: { lat: number; lng: number }, maxKm: number): Promise<NearPlace[]> {
  const names = kind === 'train' ? ['train'] : squares(at, maxKm);
  const rows = (await Promise.all(names.map((n) => file<Row[]>(`places/${n}`, [])))).flat();
  return rows.filter((r) => r[0] === kind)
    .map(([, lat, lng, en = '', ml = '', phone = '', code]) => ({ lat, lng, en, ml, phone, code, km: km(at, { lat, lng }) }))
    .filter((p) => p.km <= maxKm)
    .sort((a, b) => a.km - b.km);
}
