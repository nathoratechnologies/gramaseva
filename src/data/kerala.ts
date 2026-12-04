// Every panchayat, municipality and corporation of Kerala, with its wards (made by scripts/fetch-wards.mjs).
// The list loads with the app; a district's wards load only when one of its panchayats is used.
import type { Village, Ward } from '../types';
import { norm } from '../lib/panchayat';

type Body = [code: string, ml: string, en: string, lat: number, lng: number, wards: number, alt?: string];
type Index = { districts: [string, string][]; bodies: Body[] };
type WardRow = [ml: string, en: string, member: string, role?: string];
const json = import.meta.glob<{ default: unknown }>('./kerala/*.json');
const load = async <T>(name: string) => (await json[`./kerala/${name}.json`]()).default as T;

const KIND: Record<string, string> = { G: 'ഗ്രാമപഞ്ചായത്ത്', M: 'നഗരസഭ', C: 'കോർപ്പറേഷൻ' };
/** A bare name: no "panchayat" / "municipality" and no spelling differences. */
const bare = (s: string) => norm(s.replace(/നഗരസഭ|മുനിസിപ്പാലിറ്റി|കോർപ്പറേഷൻ|municipality|corporation/gi, ''));

/**
 * Adds all of Kerala after the saved panchayats. A saved panchayat gets the official name, and a location if it had none,
 * so both records count as the same panchayat (see groupPanchayats).
 */
export async function withKerala(saved: Village[]): Promise<Village[]> {
  let ix: Index;
  try { ix = await load<Index>('index'); } catch (e) { console.error(e); return saved; } // offline on first use
  const at = new Map<string, Village>();
  const all = ix.bodies.map(([code, ml, en, lat, lng, wardCount, alt]) => {
    const [district, dEn] = ix.districts[+code.slice(1, 3) - 1];
    const v: Village = { id: code, code, name: ml, nameEn: en, panchayat: `${ml} ${KIND[code[0]]}`, district, districtEn: dEn, status: 'live', lat, lng, wardCount, auto: true };
    for (const d of [district, dEn]) for (const n of [ml, en, alt]) {
      const k = n && `${norm(d)}|${bare(n)}`;
      if (k && !at.has(k)) at.set(k, v);
    }
    return v;
  });
  const ids = new Set(saved.map((v) => v.id));
  const own = saved.map((v) => {
    const o = all.find((x) => x.id === v.id) ?? at.get(`${norm(v.district)}|${bare(v.panchayat || v.name)}`);
    return o ? { ...v, code: o.code, wardCount: o.wardCount, panchayat: o.panchayat, district: o.district, districtEn: o.districtEn, ...(v.lat || v.lng ? {} : { lat: o.lat, lng: o.lng }) } : v;
  });
  return [...own, ...all.filter((v) => !ids.has(v.id))];
}

/** Wards of every panchayat in the district of `code`. */
export async function districtWards(code: string): Promise<Record<string, Ward[]>> {
  const rows = await load<Record<string, WardRow[]>>(`wards-${+code.slice(1, 3)}`);
  return Object.fromEntries(Object.entries(rows).map(([k, list]) => [k, list.map(([name, nameEn, member, role], i) => ({ no: i + 1, name, nameEn, member, role: role ?? 'Member' }))]));
}
