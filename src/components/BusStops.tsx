// Bus stops near the chosen panchayat. Tap one to see the buses that call there and their times, all inside the app.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { nearbyBusTimes, nearbyPlaces } from '../lib/places';
import { km as distance, tr } from '../lib/util';
import type { Timing } from '../types';
import { plain, useCentre } from './Nearby';
import { LoadError, Loading } from './ui';

/** A stop's name without "bus stop", "junction" and the like, so the same stop matches however it was typed. */
const stopKey = (s: string) => plain(s.replace(/ബസ്\s*(സ്റ്റോപ്പ്|സ്റ്റാൻഡ്|സ്റ്റാന്റ്)|ജംഗ്ഷൻ|ജങ്ഷൻ|\b(ksrtc|bus|stop|stand|station|junction|jn|jct)\b/gi, ''));

interface Bus { min: number; to: string; about: string }
interface Stop { id: string; names: string[]; km: number | null; lat?: number; lng?: number; buses: Bus[]; official: boolean }

const clock = (m: number) => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;

/** times: the bus times people added in this panchayat. */
export function BusStops({ times }: { times: Timing[] }) {
  const { lang, L } = useApp();
  const [at, retryAt, errAt] = useCentre();
  const [data, retry, err] = useLoad(() => (at ? Promise.all([nearbyBusTimes(at, 18), nearbyPlaces('bus', at, 8)]) : Promise.resolve(undefined)), [at?.lat, at?.lng]);
  const [q, setQ] = useState('');
  const [max, setMax] = useState(10);
  if (errAt || err) return <LoadError retry={errAt ? retryAt : retry} />;
  if (at === null) return null;
  if (!at || !data) return <Loading />;

  const pick = (en: string, ml: string) => (lang === 'ml' ? ml || en : en || ml);
  const stops: Stop[] = data[0].map((s) => ({
    id: `${s.lat},${s.lng}`, names: [s.en, s.ml], km: s.km, lat: s.lat, lng: s.lng, official: true,
    buses: s.buses.map((b) => ({ min: b.min, to: pick(b.en, b.ml), about: '' })),
  }));
  const find = (names: string[], lat?: number, lng?: number) => {
    const k = names.map(stopKey).filter(Boolean);
    return stops.find((s) => s.lat != null && lat != null && distance({ lat: s.lat, lng: s.lng! }, { lat, lng: lng! }) < 0.3)
      ?? stops.find((s) => s.names.map(stopKey).some((n) => k.includes(n)) && (lat == null || s.lat == null || distance({ lat: s.lat, lng: s.lng! }, { lat, lng: lng! }) < 2.5));
  };
  for (const p of data[1]) if (!find([p.en, p.ml], p.lat, p.lng)) stops.push({ id: `${p.lat},${p.lng}`, names: [p.en, p.ml], km: p.km, lat: p.lat, lng: p.lng, buses: [], official: false });
  for (const t of times) {
    const names = [t.en?.stop ?? t.stop, t.stop];
    let s = find(names);
    if (!s) { s = { id: t.id, names, km: null, buses: [], official: false }; stops.push(s); }
    const [h, m] = t.time.split(':').map(Number);
    s.buses.push({ min: h * 60 + m, to: tr(t, 'to', lang), about: tr(t, 'name', lang) });
  }
  // This panchayat's own stops first, then stops with known times, nearest first.
  const rank = (s: Stop) => (s.km == null ? 0 : s.buses.length ? 1 : 2);
  stops.sort((a, b) => rank(a) - rank(b) || (a.km ?? 0) - (b.km ?? 0) || b.buses.length - a.buses.length);
  const t = plain(q);
  const rows = stops.filter((s) => !t || s.names.some((n) => plain(n).includes(t)));
  return (
    <>
      <p className="section">{L('അടുത്തുള്ള ബസ് സ്റ്റോപ്പുകൾ', 'Bus stops nearby')} ({stops.length})</p>
      <p className="muted small">{L('സ്റ്റോപ്പ് തൊട്ടാൽ അവിടെ വരുന്ന ബസുകളും സമയവും കാണാം.', 'Tap a stop to see its buses and times.')}</p>
      {stops.length > 10 && (
        <label className="input row nowrap" htmlFor="stopq" style={{ minHeight: 48, gap: 10 }}>
          <Search size={18} color="var(--grey)" aria-hidden />
          <input id="stopq" value={q} onChange={(e) => { setQ(e.target.value); setMax(10); }} placeholder={L('സ്റ്റോപ്പ് തിരയുക', 'Search a stop')}
            style={{ border: 0, outline: 0, flex: 1, minWidth: 0, fontSize: 16, background: 'transparent' }} />
        </label>
      )}
      {rows.slice(0, max).map((s) => <StopCard key={s.id} s={s} name={pick(s.names[0], s.names[1])} />)}
      {rows.length > max && <button className="btn block outline" onClick={() => setMax(max + 20)}>{L('കൂടുതൽ സ്റ്റോപ്പുകൾ', 'More stops')} ({rows.length - max})</button>}
      {rows.length === 0 && <p className="muted center">{L('ഒന്നും കിട്ടിയില്ല.', 'Nothing found.')}</p>}
      <p className="muted small center">{L('സ്വകാര്യ ബസ് സമയം: RTO പട്ടിക (2022). സ്ഥലങ്ങൾ', 'Private bus times: RTO time sheets (2022). Places')}: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
    </>
  );
}

function StopCard({ s, name }: { s: Stop; name: string }) {
  const { profile, L } = useApp();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [max, setMax] = useState(10);
  const d = new Date(), now = d.getHours() * 60 + d.getMinutes();
  const wait = (b: Bus) => (b.min - now + 1440) % 1440;
  const places = [...new Set(s.buses.map((b) => b.to))].sort((a, b) => a.localeCompare(b));
  const list = open ? s.buses.filter((b) => !to || b.to === to).sort((a, b) => wait(a) - wait(b)) : [];
  return (
    <div className="card col" style={{ gap: 10 }}>
      <button className="row nowrap between" aria-expanded={open} onClick={() => setOpen(!open)} style={{ width: '100%', textAlign: 'left', gap: 10, background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit', cursor: 'pointer' }}>
        <span className="stack grow" style={{ minWidth: 0 }}>
          <b>🚏 {name}</b>
          <span className="muted small">{s.km != null && <><span className="num">{s.km.toFixed(1)} km</span> {L('അകലെ', 'away')} · </>}
            {s.buses.length ? L(`ദിവസം ${s.buses.length} ബസ്`, `${s.buses.length} buses a day`) : L('സമയം ചേർത്തിട്ടില്ല', 'No times yet')}</span>
        </span>
        <span aria-hidden>{open ? '▲' : '▼'}</span>
      </button>
      {open && (<>
        {places.length > 1 && (
          <select className="input" aria-label={L('എങ്ങോട്ട്?', 'Where to?')} value={to} onChange={(e) => { setTo(e.target.value); setMax(10); }}>
            <option value="">{L('എങ്ങോട്ട്? — എല്ലാം', 'Where to? — all')}</option>
            {places.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        )}
        {list.slice(0, max).map((b, i) => (
          <span key={`${b.min}${b.to}${i}`} className="row nowrap" style={{ gap: 10, alignItems: 'flex-start', width: '100%' }}>
            <b className="num" style={{ minWidth: 78 }}>{clock(b.min)}</b>
            <span className="stack grow" style={{ minWidth: 0 }}>
              <span>→ {b.to} {i === 0 && <span className="badge">{L('അടുത്തത്', 'Next')}</span>}{b.min < now && <span className="muted small"> {L('(നാളെ)', '(tomorrow)')}</span>}</span>
              {b.about && <span className="muted small">{b.about}</span>}
            </span>
          </span>
        ))}
        {list.length > max && <button className="btn sm outline" onClick={() => setMax(max + 20)}>{L('കൂടുതൽ ബസുകൾ', 'More buses')} ({list.length - max})</button>}
        {list.length > 0
          ? <span className="muted small">{s.official ? L('സ്വകാര്യ ബസുകളുടെ RTO പട്ടിക (2022) ആണ്; KSRTC ഇതിൽ ഇല്ല. സമയം മാറിയിരിക്കാം, ഉറപ്പാക്കുക.', 'From the RTO time sheets of private buses (2022), without KSRTC. Times may have changed: please confirm.') : L('ഏകദേശ സമയമാണ്. ഉറപ്പാക്കുക.', 'Times are approximate. Please confirm.')}</span>
          : <span className="muted small">{L('ഈ സ്റ്റോപ്പിലെ സമയം ഇതുവരെ കിട്ടിയിട്ടില്ല. അറിയാമെങ്കിൽ ചേർക്കൂ.', 'No times for this stop yet. Add one if you know it.')}</span>}
        {profile && <Link className="btn sm outline" to={`/timings/new?mode=bus&stop=${encodeURIComponent(name)}`}><Plus size={16} aria-hidden /> {L('ബസ് സമയം ചേർക്കുക', 'Add a bus time')}</Link>}
      </>)}
    </div>
  );
}
