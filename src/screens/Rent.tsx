import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, Minus, Plus } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { CallWhatsApp, Empty, LoadError, Loading, Screen } from '../components/ui';
import { DAY, HOUR, addDays, bookable, dayStart, freeUnits, nextFree, period, rentBy, units } from '../lib/rental';
import { ITEM_LABEL, priceText } from './Market';
import type { Lang, Listing, Rental, RentalHold, RentalStatus } from '../types';

/** Hours a machine can be booked from (6 am) and must be back by (8 pm). */
const OPEN = 6, CLOSE = 20;
const MAX_DAYS = 14, MAX_HOURS = 12;

const loc = (lang: Lang) => (lang === 'ml' ? 'ml-IN' : 'en-IN');
const dateText = (t: number, lang: Lang) => {
  const today = dayStart(Date.now());
  if (dayStart(t) === today) return lang === 'ml' ? 'ഇന്ന്' : 'Today';
  if (dayStart(t) === addDays(today, 1)) return lang === 'ml' ? 'നാളെ' : 'Tomorrow';
  return new Date(t).toLocaleDateString(loc(lang), { weekday: 'short', day: 'numeric', month: 'short' });
};
const hourText = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
/** "12 Dec – 14 Dec · 3 days" or "Tomorrow · 9am–12pm · 3 h". */
export function whenText(r: Pick<Rental, 'start' | 'end' | 'by'>, lang: Lang) {
  if (r.by === 'day') {
    const n = Math.round((r.end - r.start) / DAY);
    const last = addDays(r.end, -1);
    return `${dateText(r.start, lang)}${n > 1 ? ` – ${dateText(last, lang)}` : ''} · ${n} ${lang === 'ml' ? 'ദിവസം' : n > 1 ? 'days' : 'day'}`;
  }
  const n = Math.round((r.end - r.start) / HOUR);
  return `${dateText(r.start, lang)} · ${hourText(new Date(r.start).getHours())}–${hourText(new Date(r.end).getHours())} · ${n} ${lang === 'ml' ? 'മണിക്കൂർ' : 'h'}`;
}

function Count({ v, set, min = 1, max, label }: { v: number; set: (n: number) => void; min?: number; max: number; label: string }) {
  return (
    <span className="row nowrap between" style={{ gap: 8 }}>
      <span>{label}</span>
      <span className="stepper" style={{ height: 40 }}>
        <button aria-label="−" disabled={v <= min} onClick={() => set(Math.max(min, v - 1))}><Minus size={18} /></button>
        <b className="num" style={{ minWidth: 28 }}>{v}</b>
        <button aria-label="+" disabled={v >= max} onClick={() => set(Math.min(max, v + 1))}><Plus size={18} /></button>
      </span>
    </span>
  );
}

/** Book a tool / machine for a date (and time): shows how many units are free and blocks full periods. */
export function RentBook() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { api, profile, lang, L, toast } = useApp();
  const [data, reload, err] = useLoad(async () => {
    const l = await api.getListing(id);
    const holds = l ? await api.listRentalHolds(l.id) : [];
    return { l, holds };
  }, [id]);
  const today = dayStart(Date.now());
  const [day, setDay] = useState(today);
  const [hour, setHour] = useState<number | null>(null);
  const [n, setN] = useState(1);
  const [want, setWant] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  if (err) return <Screen title={L('ബുക്ക് ചെയ്യുക', 'Book')}><LoadError retry={reload} /></Screen>;
  if (!data || !profile) return <Screen title={L('ബുക്ക് ചെയ്യുക', 'Book')}><Loading /></Screen>;
  const { l, holds } = data;
  if (!l || !bookable(l)) return <Screen title={L('ബുക്ക് ചെയ്യുക', 'Book')}><Empty text={L('ഈ സാധനം ഇപ്പോൾ ബുക്ക് ചെയ്യാൻ പറ്റില്ല.', 'This item can no longer be booked.')}><Link className="btn outline" to="/market?kind=rent">{L('മറ്റുള്ളവ നോക്കുക', 'See other items')}</Link></Empty></Screen>;
  const by = rentBy(l);
  const own = l.sellerUid === profile.uid;
  const total = units(l);
  const maxN = by === 'day' ? MAX_DAYS : MAX_HOURS;
  const days = Array.from({ length: 21 }, (_, i) => addDays(today, i));
  const now = Date.now();

  // Units free for the chosen length starting at t.
  const freeAt = (t: number) => { const p = period(by, t, n); return freeUnits(l, holds, p.start, p.end); };
  const hourOk = (d: number, h: number) => h + n <= CLOSE && d + h * HOUR >= now - 15 * 60000;
  /** Best a day can offer: for daily, the units free from that day; for hourly, the most free at any start hour. */
  const dayFree = (d: number) => (by === 'day' ? freeAt(d)
    : Math.max(0, ...Array.from({ length: CLOSE - OPEN }, (_, i) => OPEN + i).filter((h) => hourOk(d, h)).map((h) => freeAt(d + h * HOUR))));

  const start = by === 'day' ? day : hour == null ? null : day + hour * HOUR;
  const free = start == null ? null : freeAt(start);
  const ok = start != null && free != null && free >= want && (by === 'day' || hourOk(day, hour!));
  const next = start != null && !ok ? nextFree(l, holds, by, start, n, want, OPEN, CLOSE) : null;
  const cost = l.price ? l.price * want * n : 0;
  const unitWord = by === 'day' ? L('ദിവസം', n > 1 ? 'days' : 'day') : L('മണിക്കൂർ', 'hours');

  function pick(t: number) {
    setDay(dayStart(t));
    if (by === 'hour') setHour(new Date(t).getHours());
  }

  async function send() {
    if (!profile || !l || start == null || !ok || busy) return;
    setBusy(true);
    try {
      // Check again just before saving: someone may have booked meanwhile.
      const fresh = await api.listRentalHolds(l.id);
      const p = period(by, start, n);
      if (freeUnits(l, fresh, p.start, p.end) < want) {
        toast(L('ക്ഷമിക്കണം, ഇപ്പോൾ തന്നെ മറ്റൊരാൾ ബുക്ക് ചെയ്തു. വേറെ സമയം നോക്കുക.', 'Sorry, someone just booked it. Please pick another time.'));
        reload();
        return;
      }
      const at = Date.now();
      await api.createRental({
        listingId: l.id, listingTitle: l.title, villageId: l.villageId,
        ownerUid: l.sellerUid, ownerName: l.shopName || l.sellerName, ownerPhone: l.phone,
        renterUid: profile.uid, renterName: profile.name, renterPhone: profile.phone,
        qty: want, start: p.start, end: p.end, by, price: l.price, total: cost,
        ...(note.trim() ? { note: note.trim().slice(0, 300) } : {}),
        ...(own ? { offline: true, status: 'accepted' as const } : { status: 'requested' as const }),
        createdAt: at, updatedAt: at,
      });
      toast(own ? L('ആ സമയം ബ്ലോക്ക് ചെയ്തു', 'Those units are blocked') : L('ബുക്കിംഗ് അപേക്ഷ അയച്ചു. ഉടമ സ്വീകരിക്കുമ്പോൾ ഉറപ്പാകും.', 'Booking request sent. It is confirmed when the owner accepts.'));
      nav(own ? '/rentals?tab=owner' : '/rentals', { replace: true });
    } catch (e) {
      console.error(e);
      toast(L('അയയ്ക്കാൻ പറ്റിയില്ല. Internet നോക്കി വീണ്ടും ശ്രമിക്കുക.', "Couldn't send. Check your internet and try again."));
    } finally { setBusy(false); }
  }

  return (
    <Screen title={own ? L('പുറത്തെ ബുക്കിംഗ് ബ്ലോക്ക് ചെയ്യുക', 'Block an outside booking') : L('തീയതി തിരഞ്ഞെടുത്ത് ബുക്ക് ചെയ്യുക', 'Pick a date and book')} sub={l.title}>
      <div className="card" style={{ gap: 12 }}>
        {l.photo
          ? <img src={l.photo} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 12, flex: 'none' }} />
          : <span aria-hidden style={{ width: 64, height: 64, borderRadius: 12, background: '#f1f1ec', display: 'grid', placeItems: 'center', fontSize: 30, flex: 'none' }}>{ITEM_LABEL[l.category][2]}</span>}
        <span className="stack grow" style={{ gap: 0 }}>
          <b>{l.title}</b>
          <b style={{ color: 'var(--green-dark)' }}>{priceText(l, L)}</b>
          <span className="muted small">{L(`ആകെ ${total} എണ്ണം ഉണ്ട്`, `${total} in total`)} · {l.shopName || l.sellerName}</span>
        </span>
      </div>
      {own && <div className="notice">{L('ഫോണിലൂടെയോ നേരിട്ടോ കിട്ടിയ ബുക്കിംഗ് ഇവിടെ ചേർത്താൽ ആ സമയം app-ൽ മറ്റാർക്കും ബുക്ക് ചെയ്യാൻ പറ്റില്ല.', 'Add bookings you got by phone or in person, so nobody books those units in the app.')}</div>}

      <Count label={by === 'day' ? L('എത്ര ദിവസം?', 'How many days?') : L('എത്ര മണിക്കൂർ?', 'How many hours?')} v={n} max={maxN} set={(v) => { setN(v); if (by === 'hour' && hour != null && hour + v > CLOSE) setHour(null); }} />
      {total > 1 && <Count label={L('എത്ര എണ്ണം വേണം?', 'How many do you need?')} v={want} max={total} set={setWant} />}

      <label>{by === 'day' ? L('തുടങ്ങുന്ന തീയതി', 'Start date') : L('തീയതി', 'Date')}</label>
      <div className="row nowrap" style={{ gap: 8, overflowX: 'auto', paddingBottom: 4 }} role="group" aria-label={L('തീയതി', 'Date')}>
        {days.map((d) => {
          const f = dayFree(d);
          const full = f < want;
          const on = d === day;
          return (
            <button key={d} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => { setDay(d); if (by === 'hour') setHour(null); }}
              style={{ flex: 'none', flexDirection: 'column', alignItems: 'center', minWidth: 72, minHeight: 62, gap: 2, opacity: full && !on ? 0.55 : 1 }}>
              <span className="small">{dateText(d, lang)}</span>
              <b className="small" style={{ color: on ? undefined : full ? 'var(--red, #c5221f)' : 'var(--green-dark)' }}>{full ? L('ഫുൾ', 'Full') : L(`${f} ഫ്രീ`, `${f} free`)}</b>
            </button>
          );
        })}
      </div>

      {by === 'hour' && (<>
        <label>{L('തുടങ്ങുന്ന സമയം', 'Start time')}</label>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }} role="group" aria-label={L('സമയം', 'Time')}>
          {Array.from({ length: CLOSE - OPEN }, (_, i) => OPEN + i).map((h) => {
            if (!hourOk(day, h)) return null;
            const f = freeAt(day + h * HOUR);
            const full = f < want;
            return (
              <button key={h} className={'chip' + (hour === h ? ' on' : '')} disabled={full} aria-pressed={hour === h} onClick={() => setHour(h)}
                style={{ flexDirection: 'column', minWidth: 68, gap: 0, opacity: full ? 0.45 : 1 }}>
                <b>{hourText(h)}</b><span className="small">{full ? L('ഫുൾ', 'Full') : L(`${f} ഫ്രീ`, `${f} free`)}</span>
              </button>
            );
          })}
          {Array.from({ length: CLOSE - OPEN }, (_, i) => OPEN + i).every((h) => !hourOk(day, h)) && <span className="muted">{L('ഇന്നത്തെ സമയം കഴിഞ്ഞു. മറ്റൊരു ദിവസം തിരഞ്ഞെടുക്കുക.', 'No more times today. Pick another day.')}</span>}
        </div>
        <p className="muted small">{L(`രാവിലെ ${OPEN} മുതൽ വൈകിട്ട് ${CLOSE - 12} വരെ`, `Between ${OPEN} am and ${CLOSE - 12} pm`)}</p>
      </>)}

      {start != null && (ok ? (
        <div className="notice" style={{ display: 'block' }}>
          <b><CalendarDays size={16} aria-hidden style={{ verticalAlign: -3 }} /> {whenText({ ...period(by, start, n), by }, lang)}</b>
          <div className="small">{L(`${want} എണ്ണം · ${free} എണ്ണം ഫ്രീ ഉണ്ട്`, `${want} unit${want > 1 ? 's' : ''} · ${free} free at this time`)}</div>
          {!own && <div><b>{cost ? `₹${cost.toLocaleString('en-IN')}` : L('വാടക ഉടമയോട് ചോദിക്കുക', 'Ask the owner for the rent')}</b>{cost ? <span className="small"> ({`₹${l.price} × ${want} × ${n} ${unitWord}`})</span> : null}</div>}
        </div>
      ) : (
        <div className="notice bad" style={{ display: 'block' }}>
          <b>{L('ഈ സമയത്ത് ഫ്രീ ഇല്ല', 'Not free at this time')}</b>
          <div className="small">{free ? L(`${free} എണ്ണം മാത്രമേ ഫ്രീ ഉള്ളൂ. എണ്ണം കുറയ്ക്കുകയോ മറ്റൊരു തീയതി / സമയം തിരഞ്ഞെടുക്കുകയോ ചെയ്യുക.`, `Only ${free} free. Ask for fewer, or pick another date or time.`) : L('എല്ലാം ബുക്ക് ആയി. മറ്റൊരു തീയതി / സമയം തിരഞ്ഞെടുക്കുക.', 'All booked. Pick another date or time.')}</div>
          {next != null && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => pick(next)}>{L('അടുത്ത ഫ്രീ സമയം', 'Next free')}: {by === 'day' ? dateText(next, lang) : `${dateText(next, lang)} ${hourText(new Date(next).getHours())}`}</button>}
        </div>
      ))}

      <label htmlFor="rnote">{own ? L('ആർക്ക് / കുറിപ്പ് (വേണമെങ്കിൽ)', 'Who / note (optional)') : L('ഉടമയോട് പറയാനുള്ളത് (വേണമെങ്കിൽ)', 'Message to the owner (optional)')}</label>
      <textarea id="rnote" className="input" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
        placeholder={own ? L('ഉദാ: രാജൻ, ഫോണിൽ ബുക്ക് ചെയ്തു', 'e.g. Rajan, booked by phone') : L('ഉദാ: വീട്ടിൽ എത്തിക്കാമോ? ഓപ്പറേറ്റർ വേണം', 'e.g. Can you bring it home? Need an operator')} />
      <button className="btn block" disabled={!ok || busy} onClick={send}>
        {own ? L('ബ്ലോക്ക് ചെയ്യുക', 'Block these units') : L('ബുക്കിംഗ് അപേക്ഷ അയയ്ക്കുക', 'Send booking request')}
      </button>
      {!own && <p className="muted small">{L('അപേക്ഷ അയച്ചാൽ ആ സമയം നിങ്ങൾക്കായി മാറ്റിവെക്കും. ഉടമ സ്വീകരിക്കുമ്പോൾ ബുക്കിംഗ് ഉറപ്പാകും. മുൻകൂർ പണം അയയ്ക്കരുത്; സാധനം കിട്ടുമ്പോൾ കൊടുക്കുക.', 'Sending holds this time for you. The booking is confirmed when the owner accepts. Don\'t pay in advance; pay when you get the item.')}</p>}
    </Screen>
  );
}

const STATUS: Record<RentalStatus, [string, string, string]> = {
  requested: ['മറുപടി കാത്തിരിക്കുന്നു', 'Waiting for the owner', 'badge warn'],
  accepted: ['ഉറപ്പായി', 'Confirmed', 'badge'],
  out: ['കൈമാറി', 'Handed over', 'badge'],
  returned: ['തിരിച്ചു കിട്ടി', 'Returned', 'badge grey'],
  declined: ['ഉടമ നിരസിച്ചു', 'Declined', 'badge grey'],
  cancelled: ['റദ്ദാക്കി', 'Cancelled', 'badge grey'],
};

/** Bookings I made, and requests for my tools / machines. */
export function MyRentals() {
  const { api, profile, lang, L, pair, toast } = useApp();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'owner' ? 'owner' : 'renter';
  const [data, reload, err] = useLoad(async () => {
    if (!profile) return null;
    const [mine, forMe] = await Promise.all([api.listRentals('renterUid', profile.uid), api.listRentals('ownerUid', profile.uid)]);
    return { mine: mine.filter((r) => !r.offline), forMe };
  }, [profile?.uid ?? '']);
  if (!profile) return null;
  const list = data ? (tab === 'owner' ? data.forMe : data.mine) : undefined;
  const now = Date.now();
  // Open ones first (soonest first), then the finished ones (latest first).
  const open = (r: Rental) => (r.status === 'requested' || r.status === 'accepted' || r.status === 'out') && (r.status === 'out' || r.end > now);
  const rows = list ? [...list.filter(open), ...list.filter((r) => !open(r)).sort((a, b) => b.start - a.start)] : [];
  const newCount = data?.forMe.filter((r) => r.status === 'requested' && r.end > now).length ?? 0;

  async function setStatus(r: Rental, s: RentalStatus) {
    try {
      if (s === 'accepted') {
        // Accepting must not promise more units than the owner has, counting only confirmed bookings.
        const [holds, l] = await Promise.all([api.listRentalHolds(r.listingId), api.getListing(r.listingId)]);
        const firm: RentalHold[] = holds.filter((h) => h.status === 'accepted' || h.status === 'out');
        if (l && freeUnits(l, firm, r.start, r.end, r.id) < r.qty) {
          toast(L('ആ സമയത്ത് മതിയായ എണ്ണം ഫ്രീ ഇല്ല. ഇത് നിരസിക്കുകയോ ആളെ വിളിച്ച് സമയം മാറ്റുകയോ ചെയ്യുക.', 'Not enough units free at that time. Decline it, or call them to change the time.'));
          return;
        }
      }
      await api.setRentalStatus(r.id, s);
      toast(pair([STATUS[s][0], STATUS[s][1]]));
      reload();
    } catch (e) { console.error(e); toast(L('മാറ്റാൻ പറ്റിയില്ല', "Couldn't update")); }
  }

  return (
    <Screen title={L('വാടക ബുക്കിംഗുകൾ', 'Rental bookings')}>
      <div className="tabs" style={{ gridTemplateColumns: '1fr 1fr' }} role="group">
        <button className={tab === 'renter' ? 'on' : ''} aria-pressed={tab === 'renter'} onClick={() => setSp({}, { replace: true })}>{L('ഞാൻ ബുക്ക് ചെയ്തത്', 'I booked')}</button>
        <button className={tab === 'owner' ? 'on' : ''} aria-pressed={tab === 'owner'} onClick={() => setSp({ tab: 'owner' }, { replace: true })}>{L('എന്റെ സാധനങ്ങൾക്ക്', 'For my items')}{newCount ? ` (${newCount})` : ''}</button>
      </div>
      {err && <LoadError retry={reload} />}
      {!data && !err && <Loading />}
      {data && rows.length === 0 && (
        <Empty icon={<CalendarDays size={28} />} text={tab === 'owner' ? L('നിങ്ങളുടെ പണിയായുധങ്ങൾക്ക് ഇതുവരെ ബുക്കിംഗ് ഇല്ല.', 'No bookings for your tools yet.') : L('നിങ്ങൾ ഇതുവരെ ഒന്നും ബുക്ക് ചെയ്തിട്ടില്ല.', "You haven't booked anything yet.")}>
          <Link className="btn outline" to={tab === 'owner' ? '/market/sell?kind=rent&cat=tools' : '/market?kind=rent'}>{tab === 'owner' ? L('പണിയായുധം / മെഷീൻ ചേർക്കുക', 'Add a tool or machine') : L('വാടകയ്ക്ക് ഉള്ളവ കാണുക', 'See items for rent')}</Link>
        </Empty>
      )}
      {rows.map((r) => {
        const st = STATUS[r.status];
        const other = tab === 'owner' ? { name: r.renterName, phone: r.renterPhone } : { name: r.ownerName, phone: r.ownerPhone };
        const late = r.status === 'out' && r.end < now;
        return (
          <div key={r.id} className="card col" style={{ gap: 6, opacity: open(r) ? 1 : 0.7 }}>
            <span className="row between nowrap" style={{ gap: 8 }}>
              <b>{r.listingTitle}{r.qty > 1 ? ` × ${r.qty}` : ''}</b>
              <span className={late ? 'badge warn' : st[2]}>{late ? L('തിരിച്ചു കൊടുക്കാൻ വൈകി', 'Return overdue') : pair([st[0], st[1]])}</span>
            </span>
            <span><CalendarDays size={15} aria-hidden style={{ verticalAlign: -2 }} /> {whenText(r, lang)}</span>
            {r.total > 0 && <span className="small">₹{r.total.toLocaleString('en-IN')}</span>}
            {r.offline ? <span className="muted small">{L('app-ന് പുറത്തുള്ള ബുക്കിംഗ് (ബ്ലോക്ക്)', 'Outside booking (blocked)')}{r.note ? ` · ${r.note}` : ''}</span>
              : <span className="muted small">{tab === 'owner' ? L('ബുക്ക് ചെയ്തത്', 'Booked by') : L('ഉടമ', 'Owner')}: {other.name}{r.note ? ` · "${r.note}"` : ''}</span>}
            {!r.offline && open(r) && <CallWhatsApp phone={other.phone} text={L(`നമസ്കാരം, ഗ്രാമസേവയിലെ "${r.listingTitle}" ബുക്കിംഗിനെക്കുറിച്ച്.`, `Hello, about the "${r.listingTitle}" booking on Gramaseva.`)} />}
            {tab === 'owner' && r.status === 'requested' && r.end > now && (
              <span className="row nowrap">
                <button className="btn sm grow" onClick={() => setStatus(r, 'accepted')}>{L('സ്വീകരിക്കുക', 'Accept')}</button>
                <button className="btn sm outline grow" onClick={() => setStatus(r, 'declined')}>{L('വേണ്ട', 'Decline')}</button>
              </span>
            )}
            {tab === 'owner' && r.status === 'accepted' && (
              <span className="row nowrap">
                {!r.offline && <button className="btn sm grow" onClick={() => setStatus(r, 'out')}>{L('കൈമാറി', 'Handed over')}</button>}
                <button className="btn sm outline grow" onClick={() => setStatus(r, r.offline ? 'cancelled' : 'returned')}>{r.offline ? L('ബ്ലോക്ക് നീക്കുക', 'Remove block') : L('തിരിച്ചു കിട്ടി', 'Returned')}</button>
              </span>
            )}
            {tab === 'owner' && r.status === 'out' && <button className="btn sm" onClick={() => setStatus(r, 'returned')}>{L('തിരിച്ചു കിട്ടി', 'Returned')}</button>}
            {tab === 'renter' && (r.status === 'requested' || r.status === 'accepted') && r.end > now && (
              <button className="btn sm outline" onClick={() => setStatus(r, 'cancelled')}>{L('ബുക്കിംഗ് റദ്ദാക്കുക', 'Cancel booking')}</button>
            )}
            {tab === 'renter' && (r.status === 'declined' || r.status === 'cancelled') && <Link className="link small" to={`/rent/${r.listingId}`}>{L('മറ്റൊരു സമയം ബുക്ക് ചെയ്യുക ›', 'Book another time ›')}</Link>}
          </div>
        );
      })}
    </Screen>
  );
}

/** Home card: new requests for my tools, and my next confirmed booking. */
export function RentalsCard() {
  const { api, profile, lang, L } = useApp();
  const [d] = useLoad(async () => {
    if (!profile) return null;
    const [mine, forMe] = await Promise.all([api.listRentals('renterUid', profile.uid), api.listRentals('ownerUid', profile.uid)]);
    const now = Date.now();
    const asks = forMe.filter((r) => r.status === 'requested' && r.end > now).length;
    const next = mine.filter((r) => (r.status === 'accepted' || r.status === 'requested') && r.end > now)[0];
    return asks || next ? { asks, next } : null;
  }, [profile?.uid ?? '']);
  if (!d) return null;
  return (
    <Link to={d.asks ? '/rentals?tab=owner' : '/rentals'} className="card" style={{ background: '#fdf8e8' }}>
      <span aria-hidden style={{ fontSize: 26 }}>📅</span>
      <span className="grow stack" style={{ gap: 0 }}>
        <b>{d.asks ? L(`${d.asks} പുതിയ വാടക ബുക്കിംഗ് അപേക്ഷ`, `${d.asks} new rental booking request${d.asks > 1 ? 's' : ''}`) : L('എന്റെ വാടക ബുക്കിംഗ്', 'My rental booking')}</b>
        {d.next && <span className="muted small">{d.next.listingTitle} · {whenText(d.next, lang)}</span>}
      </span>
    </Link>
  );
}

/** "Book dates" button for a tool / machine for rent. */
export function BookButton({ l }: { l: Pick<Listing, 'id' | 'kind' | 'category' | 'sellerUid'> }) {
  const { profile, L } = useApp();
  if (!bookable(l)) return null;
  const own = profile?.uid === l.sellerUid;
  return <Link className={'btn block' + (own ? ' outline' : '')} to={`/rent/${l.id}`}><CalendarDays size={18} aria-hidden /> {own ? L('പുറത്തെ ബുക്കിംഗ് ബ്ലോക്ക് ചെയ്യുക', 'Block an outside booking') : L('തീയതി നോക്കി ബുക്ക് ചെയ്യുക', 'Check dates and book')}</Link>;
}
