// Places near the chosen panchayat, filled in by themselves (nobody has to add them).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Navigation, Plus, Search } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { searchPlaces } from '../lib/geo';
import { nearbyPlaces, type PlaceKind } from '../lib/places';
import { myPoint } from '../lib/pincode';
import { hasPoint, tr } from '../lib/util';
import type { Timing } from '../types';
import { CallButton, LoadError, Loading } from './ui';

const INFO: Record<PlaceKind, { km: number; title: [string, string]; google: string }> = {
  hospital: { km: 12, title: ['അടുത്തുള്ള ആശുപത്രികൾ', 'Hospitals nearby'], google: 'hospitals' },
  school: { km: 8, title: ['അടുത്തുള്ള സ്കൂളുകൾ / കോളേജുകൾ', 'Schools and colleges nearby'], google: 'schools' },
  office: { km: 10, title: ['അടുത്തുള്ള ഓഫീസുകൾ', 'Offices nearby'], google: 'government offices' },
  train: { km: 45, title: ['അടുത്തുള്ള റെയിൽവേ സ്റ്റേഷനുകൾ', 'Railway stations nearby'], google: 'railway station' },
  bus: { km: 8, title: ['അടുത്തുള്ള ബസ് സ്റ്റാൻഡ് / സ്റ്റോപ്പ്', 'Bus stands and stops nearby'], google: 'bus stop' },
  boat: { km: 15, title: ['അടുത്തുള്ള ബോട്ട് ജെട്ടി', 'Boat jetties nearby'], google: 'boat jetty' },
};
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');

/** A stop's name without "bus stop", "junction" and the like, so the same stop matches however it was typed. */
const stopKey = (s: string) => plain(s.replace(/ബസ്\s*(സ്റ്റോപ്പ്|സ്റ്റാൻഡ്|സ്റ്റാന്റ്)|ജംഗ്ഷൻ|ജങ്ഷൻ|\b(ksrtc|bus|stop|stand|station|junction|jn|jct)\b/gi, ''));
const stopKeys = (t: Timing) => [t.stop, t.en?.stop ?? ''].map(stopKey).filter(Boolean);

/** The place to look around: my home area, or the middle of the panchayat being viewed. */
function useCentre() {
  const { profile, village, homeVillage, isHomeView } = useApp();
  return useLoad(async () => {
    if (isHomeView) { const me = myPoint(profile, homeVillage); if (me && hasPoint(me)) return me; }
    if (!village) return null;
    if (hasPoint(village)) return { lat: village.lat, lng: village.lng };
    // Saved without a location: find it by name.
    return (await searchPlaces(`${village.nameEn || village.name}, ${village.district}, Kerala`, null))[0] ?? null;
  }, [isHomeView, village?.id, profile?.pinLat, profile?.pinLng, homeVillage?.id]);
}

/** times: the bus times known in this panchayat, shown under their stop. */
export function NearbyPlaces({ kind, skip = [], times = [] }: { kind: PlaceKind; skip?: string[]; times?: Timing[] }) {
  const { L, lang, pair } = useApp();
  const [at, retryAt, errAt] = useCentre();
  const info = INFO[kind];
  const [list, retry, err] = useLoad(() => (at ? nearbyPlaces(kind, at, info.km) : Promise.resolve(undefined)), [kind, at?.lat, at?.lng]);
  const [q, setQ] = useState('');
  const first = kind === 'bus' ? 6 : 15;
  const [max, setMax] = useState(first);
  if (errAt || err) return <LoadError retry={errAt ? retryAt : retry} />;
  if (at === null) return null;
  if (!at || !list) return <Loading />;
  const have = new Set(skip.map(plain));
  const t = plain(q);
  const rows = list.filter((p) => !have.has(plain(p.en)) && !have.has(plain(p.ml)) && (!t || plain(p.en).includes(t) || plain(p.ml).includes(t)));
  // Bus times were added for stops that are not on the map: show those stops too.
  const onMap = new Set(list.flatMap((p) => [stopKey(p.en), stopKey(p.ml)]));
  const count = (x: Timing) => times.filter((y) => stopKeys(y)[0] === stopKeys(x)[0]).length;
  const extra = [...new Map(times.filter((x) => !stopKeys(x).some((k) => onMap.has(k))).map((x) => [stopKeys(x)[0], x])).values()]
    .filter((x) => !t || plain(x.stop).includes(t) || plain(x.en?.stop ?? '').includes(t))
    .sort((a, b) => count(b) - count(a));
  return (
    <>
      <p className="section">{pair(info.title)}{list.length + extra.length ? ` (${list.length + extra.length})` : ''}</p>
      {list.length > first && (
        <label className="input row nowrap" htmlFor="nearq" style={{ minHeight: 48, gap: 10 }}>
          <Search size={18} color="var(--grey)" aria-hidden />
          <input id="nearq" value={q} onChange={(e) => { setQ(e.target.value); setMax(first); }} placeholder={L('പേര് തിരയുക', 'Search by name')}
            style={{ border: 0, outline: 0, flex: 1, minWidth: 0, fontSize: 16, background: 'transparent' }} />
        </label>
      )}
      {extra.map((x) => (
        <div key={x.id} className="card" style={{ alignItems: 'flex-start' }}>
          <span className="stack grow" style={{ minWidth: 0 }}><b>{tr(x, 'stop', lang)}</b><StopBuses names={[x.stop, x.en?.stop ?? '']} times={times} /></span>
        </div>
      ))}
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
              {kind === 'bus' && <StopBuses names={[p.en, p.ml]} times={times} />}
            </span>
            <CallButton phone={p.phone} />
          </div>
        );
      })}
      {rows.length > max && <button className="btn block outline" onClick={() => setMax(max + 30)}>{L('കൂടുതൽ കാണിക്കുക', 'Show more')} ({rows.length - max})</button>}
      {rows.length + extra.length === 0 && <p className="muted small">{L('ഒന്നും കിട്ടിയില്ല. താഴെ Google Maps-ൽ നോക്കുക.', 'Nothing found. Try Google Maps below.')}</p>}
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

/** Buses of one stop: the times known in the app (next bus first), and where to look for the rest. No free, current timetable of all Kerala buses exists. */
function StopBuses({ names, times }: { names: string[]; times: Timing[] }) {
  const { profile, village, lang, L } = useApp();
  const [open, setOpen] = useState(false);
  const keys = names.map(stopKey).filter(Boolean);
  const mine = times.filter((t) => stopKeys(t).some((k) => keys.includes(k))).sort((a, b) => a.time.localeCompare(b.time));
  const now = new Date().toTimeString().slice(0, 5);
  const later = mine.filter((t) => t.time >= now);
  const name = (lang === 'ml' ? names[1] || names[0] : names[0] || names[1]);
  const go = { target: '_blank', rel: 'noreferrer' };
  const time = (t: Timing) => { const [h, m] = t.time.split(':'); return `${(+h + 11) % 12 + 1}:${m} ${+h < 12 ? 'AM' : 'PM'}`; };
  return (
    <span className="stack" style={{ gap: 8, marginTop: 8 }}>
      <button className="btn sm" aria-expanded={open} onClick={() => setOpen(!open)}>🕒 {L('ബസുകളും സമയവും', 'Buses and times')}{mine.length ? ` (${mine.length})` : ''}</button>
      {open && (<>
        {[...later, ...mine.filter((t) => t.time < now)].map((t) => (
          <span key={t.id} className="row nowrap" style={{ gap: 10, alignItems: 'flex-start', opacity: t.time < now ? 0.6 : 1 }}>
            <b className="num" style={{ minWidth: 74 }}>{time(t)}</b>
            <span className="stack grow" style={{ minWidth: 0 }}>
              <span>{tr(t, 'from', lang)} → {tr(t, 'to', lang)} {t === later[0] && <span className="badge">{L('അടുത്തത്', 'Next')}</span>}</span>
              <span className="muted small">{tr(t, 'name', lang)}</span>
            </span>
          </span>
        ))}
        {mine.length > 0 && <span className="muted small">{L('ഏകദേശ സമയമാണ്, മാറാം. യാത്രയ്ക്ക് മുമ്പ് ഉറപ്പാക്കുക.', 'Times are approximate and can change. Please confirm before you travel.')}</span>}
        {mine.length === 0 && <span className="muted small">{L('ഈ സ്റ്റോപ്പിലെ ബസ് സമയം ഇതുവരെ ആരും ചേർത്തിട്ടില്ല.', 'Nobody has added bus times for this stop yet.')}</span>}
        <a className="btn sm outline" href={`https://www.google.com/search?q=${encodeURIComponent(`${names[0] || names[1]} ${village?.districtEn ?? ''} Kerala bus timings`)}`} {...go}><Search size={16} aria-hidden /> {L('ബസ് സമയം web-ൽ നോക്കുക', 'Look up bus times on the web')}</a>
        <a className="btn sm outline" href="https://play.google.com/store/apps/details?id=app.zophop" {...go}>🔴 {L('KSRTC live (Chalo app)', 'KSRTC live (Chalo app)')}</a>
        {profile && <Link className="btn sm outline" to={`/timings/new?mode=bus&stop=${encodeURIComponent(name)}`}><Plus size={16} aria-hidden /> {L('ബസ് സമയം ചേർക്കുക', 'Add a bus time')}</Link>}
      </>)}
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
