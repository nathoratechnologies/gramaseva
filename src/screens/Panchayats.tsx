import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home as HomeIcon, MapPin, Navigation, Search, Users } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { getPosition, reverseGeocode, type Place } from '../lib/geo';
import { norm, panchayatKey, panchayatName, roleLabel, sortedWards, wardLabel, type Panchayat } from '../lib/panchayat';
import { km, mapsEmbed, mapsLink } from '../lib/util';
import { Avatar, CallButton, CatIcon, Empty, Loading, Screen } from '../components/ui';
import { CAT_LABEL, isFree } from '../lib/util';
import { SHOP_CATS, VEHICLE_CATS, WORK_CATS, type Category, type Provider } from '../types';

/** The panchayat a point is in: by the name from the map, else the nearest one within 6 km. */
function panchayatAt(panchayats: Panchayat[], at: Place): Panchayat | null {
  if (at.panchayat && at.district) {
    const k = panchayatKey({ district: at.district, panchayat: at.panchayat });
    // Several panchayats in Kerala share a name: it must also be nearby.
    const same = [norm(at.panchayat), norm(at.panchayatEn)].filter(Boolean);
    const byName = panchayats.find((p) => p.key === k)
      ?? panchayats.find((p) => km(at, p.main) <= 20 && [p.main.name, p.main.nameEn, p.main.panchayat].some((n) => same.includes(norm(n))));
    if (byName) return byName;
  }
  const near = panchayats
    .filter((p) => p.main.status === 'live')
    .map((p) => ({ p, d: km(at, p.main) }))
    .sort((x, y) => x.d - y.d)[0];
  return near && near.d <= 6 ? near.p : null;
}

/** Shows the panchayat the phone is in by itself; any other one is found by typing its name. */
export function PanchayatChooser({ selected, onPick, onNotFound }: { selected?: string | null; onPick: (p: Panchayat) => void; onNotFound?: (place: Place) => void }) {
  const { panchayats, lang, L } = useApp();
  const [max, setMax] = useState(30);
  const [q, setQ] = useState('');
  const [at, setAt] = useState<Place | null>(null);
  const [state, setState] = useState<'finding' | 'done' | 'failed'>('finding');
  const here = useMemo(() => (at ? panchayatAt(panchayats, at) : null), [panchayats, at]);
  const t = q.trim().toLowerCase();
  const hits = useMemo(() => {
    if (!t) return [];
    const n = norm(t);
    const starts = (p: Panchayat) => Number(norm(p.main.name).startsWith(n) || norm(p.main.nameEn).startsWith(n));
    return panchayats
      .filter((p) => [p.main.name, p.main.nameEn, p.main.panchayat, p.district, p.main.districtEn].some((s) => s && (s.toLowerCase().includes(t) || (!!n && norm(s).includes(n)))))
      .sort((x, y) => starts(y) - starts(x));
  }, [panchayats, t]);
  const list = t ? hits : here ? [here] : [];

  async function locate() {
    setState('finding');
    try {
      const pos = await getPosition();
      setAt(await reverseGeocode(pos.lat, pos.lng, false));
      setState('done');
    } catch { setState('failed'); }
  }
  useEffect(() => { void locate(); }, []);

  return (
    <>
      <label className="input row nowrap" htmlFor="psearch" style={{ minHeight: 50, gap: 10 }}>
        <Search size={20} color="var(--grey)" aria-hidden />
        <input id="psearch" value={q} onChange={(e) => { setQ(e.target.value); setMax(30); }} placeholder={L('മറ്റൊരു പഞ്ചായത്ത് തിരയുക', 'Search another panchayat')}
          style={{ border: 0, outline: 0, flex: 1, minWidth: 0, fontSize: 16, background: 'transparent' }} />
      </label>
      {!t && state === 'finding' && <p className="muted center">{L('നിങ്ങളുടെ സ്ഥലം കണ്ടെത്തുന്നു…', 'Finding your place…')}</p>}
      {!t && state === 'failed' && <div className="notice warn">{L('Location കിട്ടിയില്ല. ഫോണിൽ Location on ആക്കി അനുവാദം കൊടുക്കുക, അല്ലെങ്കിൽ പേര് തിരയുക.', "Couldn't get your location. Turn on Location and allow it, or search by name.")}</div>}
      {!t && state === 'done' && !here && <div className="notice warn">{L('ഈ സ്ഥലത്തെ പഞ്ചായത്ത് കണ്ടെത്താനായില്ല. പേര് തിരയുക.', "Couldn't tell which panchayat this is. Search by name.")}</div>}
      {!t && state === 'done' && here && <p className="section row" style={{ gap: 6 }}><Navigation size={16} aria-hidden />{L('നിങ്ങൾ ഇപ്പോൾ ഇവിടെയാണ്', 'You are here now')}</p>}
      {list.slice(0, max).map((p) => (
        <button key={p.key} className="card tap" disabled={p.main.status !== 'live'} onClick={() => onPick(p)}
          style={{ outline: selected === p.key ? '2px solid var(--green)' : undefined, opacity: p.main.status === 'live' ? 1 : 0.6 }}>
          <MapPin size={22} color={p.main.status === 'live' ? 'var(--green)' : 'var(--grey)'} aria-hidden />
          <span className="stack grow" style={{ textAlign: 'left' }}>
            <b>{panchayatName(p.main, lang)}</b>
            <span className="muted small">{(lang === 'en' && p.main.districtEn) || p.district}{(p.main.wards?.length || p.main.wardCount) ? ` · ${p.main.wards?.length || p.main.wardCount} ${L('വാർഡുകൾ', 'wards')}` : ''}</span>
          </span>
          {p.main.status !== 'live' && <span className="badge grey">{L('ഉടൻ വരുന്നു', 'Coming soon')}</span>}
        </button>
      ))}
      {list.length > max && <button className="btn block outline" onClick={() => setMax(max + 60)}>{L('കൂടുതൽ കാണിക്കുക', 'Show more')} ({list.length - max})</button>}
      {t && list.length === 0 && <p className="muted center">{L('ഒന്നും കിട്ടിയില്ല.', 'Nothing found.')}</p>}
      {!t && (state === 'failed' || (state === 'done' && !here)) && (
        <button className="btn block outline" onClick={locate}><Navigation size={20} aria-hidden />{L('വീണ്ടും location നോക്കുക', 'Try my location again')}</button>
      )}
      {!t && state === 'done' && !here && at && onNotFound && (
        <button className="link" style={{ alignSelf: 'center' }} onClick={() => onNotFound(at)}>{L('ഈ സ്ഥലം പുതിയതായി ചേർക്കുക', 'Add this place')}</button>
      )}
    </>
  );
}

/** Browse any panchayat (does not change the person's home panchayat). */
export function PanchayatPicker() {
  const { view, homeVillage, setView, lang, L } = useApp();
  const nav = useNavigate();
  return (
    <Screen title={L('പഞ്ചായത്ത് തിരഞ്ഞെടുക്കുക', 'Choose a panchayat')}>
      <p className="muted" style={{ fontSize: 15 }}>{L('ഏത് പഞ്ചായത്തിലെയും പണിക്കാരെയും ഡ്രൈവർമാരെയും വാർത്തകളും കാണാം. നിങ്ങളുടെ സ്വന്തം പഞ്ചായത്ത് മാറില്ല.', "See workers, drivers and news of any panchayat. Your own home panchayat doesn't change.")}</p>
      {homeVillage && (
        <button className="card tap" onClick={() => { setView(null); nav('/'); }}>
          <HomeIcon size={22} color="var(--green)" aria-hidden />
          <span className="stack grow" style={{ textAlign: 'left' }}><span className="muted small">{L('എന്റെ പഞ്ചായത്ത്', 'My home panchayat')}</span><b>{panchayatName(homeVillage, lang)}</b></span>
        </button>
      )}
      <PanchayatChooser selected={view?.key} onPick={(p) => { setView(p.key); nav('/'); }} />
      <Link to="/profile/village" className="link" style={{ alignSelf: 'center' }}>{L('എന്റെ സ്വന്തം പഞ്ചായത്ത് മാറ്റാൻ →', 'Change my home panchayat →')}</Link>
    </Screen>
  );
}

/** Everyone who works in the panchayat being viewed, grouped by work; ward filter when wards are known. */
export function PanchayatPeople() {
  const { api, village, viewIds, lang, L, pair } = useApp();
  const [ward, setWard] = useState('');
  const cats = [...WORK_CATS, ...VEHICLE_CATS, ...SHOP_CATS] as Category[];
  const [all] = useLoad(async () => {
    return api.listApprovedProviders(null, viewIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewIds.join(',')]);
  const rows = (all ?? []).filter((p) => !ward || p.ward === ward);
  const byCat = cats.map((c) => [c, rows.filter((p) => p.category === c).sort((a, b) => Number(isFree(b)) - Number(isFree(a)))] as [Category, Provider[]]).filter(([, l]) => l.length);
  const wards = sortedWards(village, lang);

  return (
    <Screen title={village ? `${panchayatName(village, lang)}` : L('ആളുകൾ', 'People')} nav>
      <p className="muted">{L('ഈ പഞ്ചായത്തിലെ എല്ലാ പണിക്കാരും ഡ്രൈവർമാരും കടകളും. ആർക്കും നേരിട്ട് വിളിക്കാം.', 'All workers, drivers and shops in this panchayat. Anyone can call them directly.')}</p>
      {wards.length > 0 && (
        <select className="input" aria-label={L('വാർഡ്', 'Ward')} value={ward} onChange={(e) => setWard(e.target.value)}>
          <option value="">{L('എല്ലാ വാർഡും', 'All wards')}</option>
          {wards.map((w) => <option key={w.no} value={String(w.no)}>{lang === 'ml' ? w.name : w.nameEn}</option>)}
        </select>
      )}
      {!all && <Loading />}
      {byCat.map(([c, list]) => (
        <div key={c} className="col" style={{ gap: 8 }}>
          <p className="section row" style={{ gap: 8 }}><CatIcon cat={c} size={20} />{pair(CAT_LABEL[c])} ({list.length})</p>
          {list.map((p) => (
            <Link key={p.uid} to={`/provider/${p.uid}`} className="card">
              <Avatar name={p.name} photo={p.photo} />
              <span className="stack grow">
                <b>{p.name}</b>
                <span className="muted small">
                  <span className={'dot' + (isFree(p) ? '' : ' off')} /> {isFree(p) ? L('ഇപ്പോൾ ഫ്രീ', 'Free now') : L('തിരക്കിലാണ്', 'Busy')}
                  {p.category === 'other' && p.jobTitle ? ` · ${p.jobTitle}` : ''}{p.ward ? ` · ${wardLabel(village, p.ward, lang)}` : ''}
                </span>
              </span>
              <CallButton phone={p.phone} />
            </Link>
          ))}
        </div>
      ))}
      {all && byCat.length === 0 && (
        <Empty icon={<Users size={40} />} text={L('ഈ പഞ്ചായത്തിൽ ഇതുവരെ ആരും ചേർന്നിട്ടില്ല. പണിക്കാരോട് ഗ്രാമസേവയിൽ ചേരാൻ പറയൂ.', 'No one has joined in this panchayat yet. Ask workers to join Gramaseva.')} />
      )}
    </Screen>
  );
}

/** Ward list with the elected members. */
export function WardList() {
  const { village, lang, L } = useApp();
  // Official lists have real ward numbers: show them in that order.
  const wards = village?.official ? village.wards ?? [] : sortedWards(village, lang);
  const [sel, setSel] = useState<number | null>(null);
  const area = village ? `${village.nameEn || village.name}, ${village.district}, Kerala` : '';
  const wardQ = (w: { nameEn: string }) => `${w.nameEn}, ${area}`;
  const cur = wards.find((w) => w.no === sel);
  const q = cur ? wardQ(cur) : village ? `${panchayatName(village, 'en')}, ${village.district}, Kerala` : '';
  return (
    <Screen title={L('വാർഡുകളും മെമ്പർമാരും', 'Wards and members')}>
      {village && <p className="muted">{panchayatName(village, lang)} · {village.district}</p>}
      {village && (
        <div className="stack" style={{ gap: 6 }}>
          <iframe key={q} title="map" src={mapsEmbed(q)} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            style={{ width: '100%', height: 250, border: 0, borderRadius: 14, background: 'var(--green-soft)' }} />
          <a className="link small" href={mapsLink(q)} target="_blank" rel="noreferrer">
            <MapPin size={14} /> {L('Google Maps-ൽ തുറക്കുക', 'Open in Google Maps')} · {cur ? (lang === 'ml' ? cur.name : cur.nameEn) : panchayatName(village, lang)}
          </a>
        </div>
      )}
      {wards.map((w) => (
        <div key={w.no} className="card" onClick={() => setSel(w.no)} style={{ cursor: 'pointer', outline: sel === w.no ? '2px solid var(--green)' : undefined }}>
          <span className="avatar" style={{ background: 'var(--green-soft)', color: 'var(--green-dark)', fontWeight: 700 }}>{village?.official ? w.no : (lang === 'ml' ? w.name : w.nameEn).slice(0, 1)}</span>
          <span className="stack grow">
            <b>{lang === 'ml' ? w.name : w.nameEn}</b>
            <span className="muted small">{w.member}{w.role !== 'Member' ? ` · ${roleLabel(w.role, lang)}` : ''}</span>
          </span>
          <MapPin size={20} color="var(--green)" aria-label={L('മാപ്പിൽ കാണുക', 'Show on map')} />
        </div>
      ))}
      {village?.official && <p className="muted small center">{L('2025-ൽ തിരഞ്ഞെടുക്കപ്പെട്ട മെമ്പർമാർ · സംസ്ഥാന തിരഞ്ഞെടുപ്പ് കമ്മീഷൻ', 'Members elected in 2025 · State Election Commission, Kerala')}</p>}
      {wards.length === 0 && <Empty text={L('ഈ പഞ്ചായത്തിന്റെ വാർഡ് ലിസ്റ്റ് ഇതുവരെ ചേർത്തിട്ടില്ല.', "This panchayat's ward list hasn't been added yet.")} />}
    </Screen>
  );
}
