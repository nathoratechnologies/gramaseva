// Places near the chosen panchayat, filled in by themselves (nobody has to add them).
import { useState } from 'react';
import { MapPin, Navigation, Search } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { searchPlaces } from '../lib/geo';
import { nearbyPlaces, type PlaceKind } from '../lib/places';
import { myPoint } from '../lib/pincode';
import { hasPoint } from '../lib/util';
import { CallButton, LoadError, Loading } from './ui';

const INFO: Record<PlaceKind, { km: number; title: [string, string]; google: string }> = {
  hospital: { km: 12, title: ['അടുത്തുള്ള ആശുപത്രികൾ', 'Hospitals nearby'], google: 'hospitals' },
  school: { km: 8, title: ['അടുത്തുള്ള സ്കൂളുകൾ / കോളേജുകൾ', 'Schools and colleges nearby'], google: 'schools' },
  office: { km: 10, title: ['അടുത്തുള്ള ഓഫീസുകൾ', 'Offices nearby'], google: 'government offices' },
  train: { km: 45, title: ['അടുത്തുള്ള റെയിൽവേ സ്റ്റേഷനുകൾ', 'Railway stations nearby'], google: 'railway station' },
  bus: { km: 8, title: ['അടുത്തുള്ള ബസ് സ്റ്റാൻഡ് / സ്റ്റോപ്പ്', 'Bus stands and stops nearby'], google: 'bus stop' },
  boat: { km: 15, title: ['അടുത്തുള്ള ബോട്ട് ജെട്ടി', 'Boat jetties nearby'], google: 'boat jetty' },
};
export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');

/** The place to look around: my home area, or the middle of the panchayat being viewed. */
export function useCentre() {
  const { profile, village, homeVillage, isHomeView } = useApp();
  return useLoad(async () => {
    if (isHomeView) { const me = myPoint(profile, homeVillage); if (me && hasPoint(me)) return me; }
    if (!village) return null;
    if (hasPoint(village)) return { lat: village.lat, lng: village.lng };
    // Saved without a location: find it by name.
    return (await searchPlaces(`${village.nameEn || village.name}, ${village.district}, Kerala`, null))[0] ?? null;
  }, [isHomeView, village?.id, profile?.pinLat, profile?.pinLng, homeVillage?.id]);
}

export function NearbyPlaces({ kind, skip = [] }: { kind: PlaceKind; skip?: string[] }) {
  const { L, lang, pair } = useApp();
  const [at, retryAt, errAt] = useCentre();
  const info = INFO[kind];
  const [list, retry, err] = useLoad(() => (at ? nearbyPlaces(kind, at, info.km) : Promise.resolve(undefined)), [kind, at?.lat, at?.lng]);
  const [q, setQ] = useState('');
  const [max, setMax] = useState(15);
  if (errAt || err) return <LoadError retry={errAt ? retryAt : retry} />;
  if (at === null) return null;
  if (!at || !list) return <Loading />;
  const have = new Set(skip.map(plain));
  const t = plain(q);
  const rows = list.filter((p) => !have.has(plain(p.en)) && !have.has(plain(p.ml)) && (!t || plain(p.en).includes(t) || plain(p.ml).includes(t)));
  return (
    <>
      <p className="section">{pair(info.title)}{list.length ? ` (${list.length})` : ''}</p>
      {list.length > 15 && (
        <label className="input row nowrap" htmlFor="nearq" style={{ minHeight: 48, gap: 10 }}>
          <Search size={18} color="var(--grey)" aria-hidden />
          <input id="nearq" value={q} onChange={(e) => { setQ(e.target.value); setMax(15); }} placeholder={L('പേര് തിരയുക', 'Search by name')}
            style={{ border: 0, outline: 0, flex: 1, minWidth: 0, fontSize: 16, background: 'transparent' }} />
        </label>
      )}
      {rows.slice(0, max).map((p) => {
        const name = (lang === 'ml' ? p.ml || p.en : p.en || p.ml);
        const find = kind === 'train' ? `${p.en || p.ml} railway station` : p.en || p.ml;
        return (
          <div key={`${p.lat},${p.lng},${name}`} className="card" style={{ alignItems: 'flex-start' }}>
            <span className="stack grow" style={{ minWidth: 0 }}>
              <b>{name}</b>
              <span className="muted small"><span className="num">{p.km < 10 ? p.km.toFixed(1) : Math.round(p.km)} km</span> {L('അകലെ', 'away')}</span>
              <span className="row" style={{ gap: 16, marginTop: 4 }}>
                <a className="link small" href={`https://www.google.com/maps/search/${encodeURIComponent(find)}/@${p.lat},${p.lng},16z`} target="_blank" rel="noreferrer"><MapPin size={13} aria-hidden /> Google Maps</a>
                {kind === 'train' ? null
                  : <a className="link small" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`} target="_blank" rel="noreferrer"><Navigation size={13} aria-hidden /> {L('വഴി', 'Directions')}</a>}
              </span>
              {kind === 'train' && <StationTrains code={p.code} find={find} />}
            </span>
            <CallButton phone={p.phone} />
          </div>
        );
      })}
      {rows.length > max && <button className="btn block outline" onClick={() => setMax(max + 30)}>{L('കൂടുതൽ കാണിക്കുക', 'Show more')} ({rows.length - max})</button>}
      {rows.length === 0 && <p className="muted small">{L('ഒന്നും കിട്ടിയില്ല. താഴെ Google Maps-ൽ നോക്കുക.', 'Nothing found. Try Google Maps below.')}</p>}
      <a className="btn block outline" href={`https://www.google.com/maps/search/${encodeURIComponent(info.google)}/@${at.lat},${at.lng},14z`} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden /> {L('Google Maps-ൽ എല്ലാം കാണുക', 'See all on Google Maps')}</a>
      <p className="muted small center">{L('വിവരങ്ങൾ', 'Data')}: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
    </>
  );
}

/** Trains of one station: live board and the full timetable, always current because they open on the train sites. */
function StationTrains({ code, find }: { code?: string; find: string }) {
  const { L } = useApp();
  const go = { target: '_blank', rel: 'noreferrer' };
  if (!code) return <a className="btn sm" style={{ marginTop: 8 }} href={`https://www.google.com/search?q=${encodeURIComponent(`${find} train time table`)}`} {...go}>🕒 {L('ട്രെയിനും സമയവും', 'Trains and times')}</a>;
  return (
    <span className="stack" style={{ gap: 8, marginTop: 8 }}>
      <a className="btn sm" href={`https://etrain.info/in?STATION=${code}`} {...go}>🕒 {L('എല്ലാ ട്രെയിനും സമയവും', 'All trains and times')}</a>
      <a className="btn sm outline" href={`https://erail.in/station-live/${code}`} {...go}>🔴 {L('ഇപ്പോൾ വരുന്ന ട്രെയിനുകൾ', 'Trains arriving now')}</a>
    </span>
  );
}

/** Where to? → Google Maps shows the buses and trains, with times where it knows them. */
export function TransitSearch() {
  const { L } = useApp();
  const [at] = useCentre();
  const [to, setTo] = useState('');
  const href = `https://www.google.com/maps/dir/?api=1${at ? `&origin=${at.lat},${at.lng}` : ''}&destination=${encodeURIComponent(`${to.trim()}, Kerala`)}&travelmode=transit`;
  return (
    <div className="card col" style={{ gap: 10 }}>
      <label htmlFor="goto"><b>{L('എങ്ങോട്ട് പോകണം?', 'Where do you want to go?')}</b></label>
      <input id="goto" className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder={L('ഉദാ: ആലപ്പുഴ', 'e.g. Alappuzha')} />
      <a className="btn block" aria-disabled={!to.trim()} style={{ textAlign: 'center', ...(to.trim() ? {} : { opacity: 0.5, pointerEvents: 'none' }) }} href={href} target="_blank" rel="noreferrer">
        {L('ബസും ട്രെയിനും Google-ൽ നോക്കുക', 'Find buses and trains on Google')}
      </a>
    </div>
  );
}
