import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Home as HomeIcon, MapPin, Navigation, Search, Users, X } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { getPosition, reverseGeocode, type Place } from '../lib/geo';
import { norm, panchayatKey, panchayatName, roleLabel, sortedWards, wardLabel, type Panchayat } from '../lib/panchayat';
import { km, mapsEmbed, mapsLink } from '../lib/util';
import { lookupPincode } from '../lib/pincode';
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

/** Letters apart between two words (for "did you mean"). */
function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

/**
 * Find a panchayat: the one the phone is in (with a big "Yes, this is mine"), or by typing its name in Malayalam or English,
 * or a PIN code, or by picking a district. Misspelt names get a "did you mean".
 * With onConfirm, a tap on a panchayat goes straight on; without it, onPick only marks it.
 */
export function PanchayatChooser({ selected, onPick, onConfirm, onNotFound }: { selected?: string | null; onPick: (p: Panchayat) => void; onConfirm?: (p: Panchayat) => void; onNotFound?: (place: Place) => void }) {
  const { panchayats, lang, L } = useApp();
  const [max, setMax] = useState(30);
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState<string | null>(null);
  const [allDistricts, setAllDistricts] = useState(false);
  const [at, setAt] = useState<Place | null>(null);
  const [state, setState] = useState<'finding' | 'done' | 'failed'>('finding');
  const [notHere, setNotHere] = useState(false); // "No, choose another" on the location card
  const here = useMemo(() => (at ? panchayatAt(panchayats, at) : null), [panchayats, at]);
  const t = q.trim().toLowerCase();
  const pin = /^\d{6}$/.test(t) ? t : '';
  const [pinAt, setPinAt] = useState<{ pin: string; lat?: number; lng?: number; failed?: boolean } | null>(null);
  useEffect(() => {
    if (!pin) return;
    let alive = true;
    setPinAt({ pin });
    lookupPincode(pin).then((i) => alive && setPinAt(i?.lat ? { pin, lat: i.lat, lng: i.lng } : { pin, failed: true }))
      .catch(() => alive && setPinAt({ pin, failed: true }));
    return () => { alive = false; };
  }, [pin]);

  // Kerala's districts, from the official list (a panchayat code carries its district number).
  const { districts, districtOf } = useMemo(() => {
    const byNo = new Map<string, { key: string; ml: string; en: string }>();
    for (const p of panchayats) {
      const no = p.main.code?.slice(1, 3);
      if (no && !byNo.has(no)) byNo.set(no, { key: no, ml: p.district, en: p.main.districtEn || p.district });
    }
    const list = [...byNo.values()].sort((a, b) => a.key.localeCompare(b.key));
    const of = (p: Panchayat) => p.main.code?.slice(1, 3)
      ?? list.find((d) => [d.ml, d.en].some((x) => norm(x) === norm(p.district) || (!!p.main.districtEn && norm(x) === norm(p.main.districtEn))))?.key;
    return { districts: list, districtOf: of };
  }, [panchayats]);

  const hits = useMemo(() => {
    if (pin) {
      if (!pinAt?.lat || pinAt.pin !== pin) return [];
      const pt = { lat: pinAt.lat, lng: pinAt.lng! };
      return panchayats.filter((p) => p.main.status === 'live' && (p.main.lat || p.main.lng))
        .map((p) => ({ p, d: km(pt, p.main) })).filter((x) => x.d <= 12).sort((a, b) => a.d - b.d).slice(0, 6).map((x) => x.p);
    }
    if (!t) return district ? panchayats.filter((p) => districtOf(p) === district).sort((a, b) => panchayatName(a.main, lang).localeCompare(panchayatName(b.main, lang), lang)) : [];
    const n = norm(t);
    const starts = (p: Panchayat) => Number(norm(p.main.name).startsWith(n) || norm(p.main.nameEn).startsWith(n));
    return panchayats
      .filter((p) => [p.main.name, p.main.nameEn, p.main.panchayat, p.district, p.main.districtEn].some((s) => s && (s.toLowerCase().includes(t) || (!!n && norm(s).includes(n)))))
      .sort((x, y) => starts(y) - starts(x));
  }, [panchayats, t, pin, pinAt, district, districtOf, lang]);

  // Nothing found by name: the closest spellings.
  const guesses = useMemo(() => {
    if (!t || pin || hits.length) return [];
    const n = norm(t);
    if (n.length < 3) return [];
    const limit = Math.max(2, Math.floor(n.length / 3));
    return panchayats
      .map((p) => ({ p, d: Math.min(...[p.main.name, p.main.nameEn].filter(Boolean).map((s) => editDistance(n, norm(s).slice(0, n.length + 2)))) }))
      .filter((x) => x.d <= limit).sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.p);
  }, [panchayats, t, pin, hits.length]);

  const list = t || district ? hits : [];
  const pick = (p: Panchayat) => (onConfirm ? onConfirm(p) : onPick(p));

  async function locate() {
    setState('finding');
    setNotHere(false);
    try {
      const pos = await getPosition();
      setAt(await reverseGeocode(pos.lat, pos.lng, false));
      setState('done');
    } catch { setState('failed'); }
  }
  useEffect(() => { void locate(); }, []);

  const card = (p: Panchayat, near?: boolean) => (
    <button key={p.key} className="card tap" disabled={p.main.status !== 'live'} onClick={() => pick(p)}
      style={{ outline: selected === p.key ? '2px solid var(--green)' : undefined, opacity: p.main.status === 'live' ? 1 : 0.6 }}>
      <span className="qic" style={{ background: 'var(--green-soft)', color: 'var(--green)', width: 44, height: 44 }}><MapPin size={22} aria-hidden /></span>
      <span className="stack grow" style={{ textAlign: 'left', gap: 0 }}>
        <b>{lang === 'ml' ? `${p.main.name} · ${p.main.nameEn}` : `${p.main.nameEn} · ${p.main.name}`}</b>
        <span className="muted small">{(lang === 'en' && p.main.districtEn) || p.district}{(p.main.wards?.length || p.main.wardCount) ? ` · ${p.main.wards?.length || p.main.wardCount} ${L('വാർഡുകൾ', 'wards')}` : ''}</span>
      </span>
      {near && <span className="badge">{L('അടുത്ത്', 'Near you')}</span>}
      {p.main.status !== 'live' && <span className="badge grey">{L('ഉടൻ വരുന്നു', 'Coming soon')}</span>}
    </button>
  );

  const showHere = !t && !district && state === 'done' && here && !notHere;
  return (
    <>
      {!t && !district && state === 'finding' && (
        <div className="card col" aria-busy="true" style={{ gap: 10 }}>
          <span className="small muted row" style={{ gap: 6 }}><Navigation size={16} aria-hidden />{L('നിങ്ങളുടെ സ്ഥലം കണ്ടെത്തുന്നു…', 'Finding your place…')}</span>
          <div className="sk" style={{ height: 22, width: '70%' }} />
          <div className="sk" style={{ height: 14, width: '45%' }} />
        </div>
      )}
      {showHere && (
        <section className="card col" style={{ gap: 10, outline: '2px solid var(--green)' }} aria-label={L('ലൊക്കേഷൻ വഴി കണ്ടെത്തിയത്', 'Found by your location')}>
          <span className="small row" style={{ gap: 6, color: 'var(--green-dark)', fontWeight: 600 }}><Navigation size={16} aria-hidden />{L('നിങ്ങളുടെ ലൊക്കേഷൻ വഴി കണ്ടെത്തി', 'Found by your location')}</span>
          <span className="stack" style={{ gap: 0 }}>
            <b style={{ fontSize: 21, lineHeight: 1.2 }}>{panchayatName(here.main, lang)}</b>
            <span style={{ fontWeight: 600 }}>{panchayatName(here.main, lang === 'ml' ? 'en' : 'ml')}</span>
            <span className="muted small">{(lang === 'en' && here.main.districtEn) || here.district}{(here.main.wards?.length || here.main.wardCount) ? ` · ${here.main.wards?.length || here.main.wardCount} ${L('വാർഡുകൾ', 'wards')}` : ''}</span>
          </span>
          {onConfirm
            ? <button className="btn block" onClick={() => onConfirm(here)}>{L('അതെ, ഇതാണ് എന്റെ പഞ്ചായത്ത്', 'Yes, this is my panchayat')}</button>
            : <button className="btn block" onClick={() => onPick(here)}>{selected === here.key ? `✓ ${L('തിരഞ്ഞെടുത്തു', 'Chosen')}` : L('ഇത് തിരഞ്ഞെടുക്കുക', 'Choose this')}</button>}
          <button className="link" style={{ alignSelf: 'center', minHeight: 40 }} onClick={() => setNotHere(true)}>{L('അല്ല, മറ്റൊന്ന് തിരഞ്ഞെടുക്കാം', 'No, choose another')}</button>
        </section>
      )}
      {!t && !district && state === 'failed' && (
        <div className="notice warn" style={{ flexDirection: 'column', gap: 8 }}>
          <span><b>{L('Location ഓഫ് ആണ്.', 'Location is off.')}</b> {L('നിങ്ങളുടെ പഞ്ചായത്ത് കണ്ടെത്താൻ മാത്രമാണ് ഇത് ഉപയോഗിക്കുന്നത്. പേര് തിരഞ്ഞാലും മതി.', "We use it only once, to find your panchayat. It's fine to search by name instead.")}</span>
          <button className="btn sm outline" style={{ alignSelf: 'flex-start' }} onClick={locate}><Navigation size={16} aria-hidden />{L('Location ഓൺ ആക്കി വീണ്ടും നോക്കുക', 'Turn on location and try again')}</button>
        </div>
      )}
      {!t && !district && state === 'done' && !here && (
        <div className="notice warn" style={{ flexDirection: 'column', gap: 8 }}>
          <span>{L('ഈ സ്ഥലത്തെ പഞ്ചായത്ത് കണ്ടെത്താനായില്ല. പേരോ പിൻകോഡോ തിരയുക.', "Couldn't tell which panchayat this is. Search by name or PIN code.")}</span>
          {at && onNotFound && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => onNotFound(at)}>{L('ഈ സ്ഥലം പുതിയതായി ചേർക്കുക', 'Add this place')}</button>}
        </div>
      )}
      {showHere && <div className="orline small">{L('അല്ലെങ്കിൽ തിരയുക', 'or search')}</div>}

      <label className="input row nowrap" htmlFor="psearch" style={{ minHeight: 52, gap: 10 }}>
        <Search size={20} color="var(--grey)" aria-hidden />
        <input id="psearch" value={q} onChange={(e) => { setQ(e.target.value); setMax(30); }} placeholder={L('പഞ്ചായത്തിന്റെ പേര് അല്ലെങ്കിൽ പിൻകോഡ്', 'Panchayat name or PIN code')}
          style={{ border: 0, outline: 0, flex: 1, minWidth: 0, fontSize: 16, background: 'transparent' }} />
        {q && <button className="iconbtn" aria-label={L('മായ്ക്കുക', 'Clear')} onClick={() => setQ('')} style={{ width: 40, height: 40 }}><X size={18} /></button>}
      </label>
      {!t && !district && <span className="muted small" style={{ marginTop: -6 }}>{L('മലയാളത്തിലോ ഇംഗ്ലീഷിലോ എഴുതാം, പിൻകോഡും മതി (ഉദാ: 695505)', 'Works in Malayalam or English, and with your PIN code (e.g. 695505)')}</span>}

      {!t && (
        <div className="stack" style={{ gap: 6 }}>
          <span className="muted small" style={{ fontWeight: 600 }}>{district ? L('ജില്ല', 'District') : L('അല്ലെങ്കിൽ ജില്ല തിരഞ്ഞെടുക്കുക', 'Or pick your district')}</span>
          <div className="chips" style={{ flexWrap: 'wrap', overflow: 'visible' }}>
            {(district ? districts.filter((d) => d.key === district) : allDistricts ? districts : districts.slice(0, 4)).map((d) => (
              <button key={d.key} className={'chip' + (district === d.key ? ' on' : '')} aria-pressed={district === d.key} onClick={() => { setDistrict(district === d.key ? null : d.key); setMax(30); }}>
                {lang === 'ml' ? d.ml : d.en}{district === d.key ? ' ✕' : ''}
              </button>
            ))}
            {!district && districts.length > 4 && <button className="chip" onClick={() => setAllDistricts(!allDistricts)} aria-expanded={allDistricts}>{allDistricts ? L('കുറച്ച് ▴', 'Fewer ▴') : L(`എല്ലാം ${districts.length} ▾`, `All ${districts.length} ▾`)}</button>}
          </div>
        </div>
      )}

      {pin && pinAt?.pin === pin && !pinAt.lat && !pinAt.failed && <p className="muted center">{L('പിൻകോഡ് നോക്കുന്നു…', 'Looking up the PIN code…')}</p>}
      {pin && pinAt?.failed && <div className="notice warn">{L('ഈ പിൻകോഡ് കണ്ടെത്താനായില്ല. Internet നോക്കുക, അല്ലെങ്കിൽ പഞ്ചായത്തിന്റെ പേര് തിരയുക.', "Couldn't look up this PIN code. Check your internet, or search by the panchayat's name.")}</div>}
      {list.length > 0 && <span className="section" style={{ margin: 0 }}>{pin ? L('ഈ പിൻകോഡിന് അടുത്തുള്ള പഞ്ചായത്തുകൾ', 'Panchayats near this PIN code') : L(`${list.length} പഞ്ചായത്തുകൾ`, `${list.length} panchayats`)}</span>}
      {list.slice(0, max).map((p) => card(p, !!here && here.key === p.key))}
      {list.length > max && <button className="btn block outline" onClick={() => setMax(max + 60)}>{L('കൂടുതൽ കാണിക്കുക', 'Show more')} ({list.length - max})</button>}
      {t && !pin && list.length === 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="stack" style={{ gap: 0 }}>
            <b>{L(`"${q.trim()}" എന്ന പേരിൽ പഞ്ചായത്ത് ഇല്ല`, `No panchayat called "${q.trim()}"`)}</b>
            <span className="muted small">{guesses.length ? L('ഇതാണോ ഉദ്ദേശിച്ചത്?', 'Did you mean this one?') : L('പിൻകോഡോ മലയാളത്തിലുള്ള പേരോ നോക്കൂ, അല്ലെങ്കിൽ ജില്ല തിരഞ്ഞെടുക്കൂ.', 'Try your PIN code or the Malayalam name, or pick your district.')}</span>
          </span>
          {guesses.map((p) => card(p))}
        </div>
      )}
      {pin && pinAt?.lat && list.length === 0 && <p className="muted center">{L('ഈ പിൻകോഡിന് അടുത്ത് പഞ്ചായത്ത് കിട്ടിയില്ല. പേര് തിരയുക.', 'No panchayat found near this PIN code. Search by name.')}</p>}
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
