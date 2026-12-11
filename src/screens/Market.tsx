import { useState, type CSSProperties } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Camera, Megaphone, Pencil, Phone, Plus, Search, ShoppingBasket, Trash2, Wallet, X } from 'lucide-react';
import { useApp, useLoad } from '../lib/app';
import { CallWhatsApp, Empty, LoadError, Loading, Screen } from '../components/ui';
import { sortedWards, wardLabel } from '../lib/panchayat';
import { compressImage, prettyDate, telHref, timeAgo } from '../lib/util';
import { isPlayApp } from '../lib/store';
import { getPosition } from '../lib/geo';
import { BlockButton } from '../components/Block';
import { OrderButton } from './Orders';
import { BookButton } from './Rent';
import { bookable, units } from '../lib/rental';
import { NearTag, PinOnlyChip, StatStars, useNear } from '../components/near';
import { nearFirst } from '../lib/pincode';
import type { RatingStat } from '../types';
import {
  DEFAULT_PAY, LISTING_CATS, LISTING_KINDS, RENT_CATS, catsFor, isBig, isTool, manyPhotos, WEEK, boyActive, sellerActive,
  type Ad, type Listing, type ListingCat, type ListingKind, type Payment, type Seller,
} from '../types';

export const ITEM_LABEL: Record<ListingCat, [string, string, string]> = {
  property: ['വീട് / സ്ഥലം', 'House / land', '🏠'], car: ['കാർ / ജീപ്പ്', 'Car / jeep', '🚗'], bike: ['ബൈക്ക് / സ്കൂട്ടർ', 'Bike / scooter', '🏍️'],
  mobile: ['മൊബൈൽ ഫോൺ', 'Mobile phone', '📱'], electronics: ['ടിവി / ഫ്രിഡ്ജ് / ലാപ്ടോപ്പ്', 'TV / fridge / laptop', '📺'], furniture: ['ഫർണിച്ചർ', 'Furniture', '🛋️'],
  milk: ['പാൽ', 'Milk', '🥛'], egg: ['മുട്ട', 'Eggs', '🥚'], vegetable: ['പച്ചക്കറി', 'Vegetables', '🥬'], fruit: ['പഴങ്ങൾ', 'Fruits', '🍌'],
  fish: ['മീൻ', 'Fish', '🐟'], meat: ['കോഴി / ഇറച്ചി', 'Chicken / meat', '🍗'], homefood: ['വീട്ടു ഭക്ഷണം / പലഹാരം', 'Home food / snacks', '🍱'],
  plants: ['ചെടി / തൈ', 'Plants / saplings', '🌱'], animals: ['പശു / ആട് / കോഴി', 'Cattle / goats / hens', '🐄'],
  tools: ['പണിയായുധങ്ങൾ', 'Work tools', '🛠️'], machines: ['മെഷീനുകൾ', 'Machines', '🚜'],
  rental: ['വാടക സാധനങ്ങൾ', 'Rental items', '🪑'], used: ['പഴയ സാധനങ്ങൾ', 'Used items', '♻️'], itemother: ['മറ്റുള്ളവ', 'Others', '📦'],
};
/** Short names for the filter buttons. */
const KIND_SHORT: Record<ListingKind, [string, string]> = { sell: ['വിൽപ്പന', 'For sale'], rent: ['വാടക', 'For rent'], buy: ['വേണം', 'Wanted'] };
/** Shown before "More": the big things and the daily ones people look for most. */
const FIRST_CATS: ListingCat[] = ['property', 'car', 'bike', 'mobile', 'electronics', 'furniture', 'milk'];
export const KIND_LABEL: Record<ListingKind, [string, string]> = { sell: ['വിൽക്കാൻ', 'For sale'], rent: ['വാടകയ്ക്ക്', 'For rent'], buy: ['വാങ്ങാൻ വേണം', 'Wanted'] };
type Spec = { k: string; ml: string; en: string; opts?: [string, string][]; num?: boolean; ph?: string };
const YEAR: Spec = { k: 'year', ml: 'വർഷം (മോഡൽ)', en: 'Year (model)', num: true, ph: '2019' };
const FUEL: Spec = { k: 'fuel', ml: 'ഇന്ധനം', en: 'Fuel', opts: [['പെട്രോൾ', 'Petrol'], ['ഡീസൽ', 'Diesel'], ['CNG', 'CNG'], ['ഇലക്ട്രിക്', 'Electric']] };
const KM: Spec = { k: 'km', ml: 'ഓടിയ km', en: 'Km driven', num: true, ph: '45000' };
const OWNERS: Spec = { k: 'owners', ml: 'എത്രാമത്തെ ഉടമ', en: 'Owner no.', opts: [['ഒന്നാം ഉടമ', '1st owner'], ['രണ്ടാം ഉടമ', '2nd owner'], ['മൂന്നോ അതിലധികമോ', '3rd or more']] };
const STATE: Spec = { k: 'state', ml: 'അവസ്ഥ', en: 'Condition', opts: [['പുതിയത്', 'New'], ['നല്ലത്', 'Good'], ['ശരാശരി', 'Fair'], ['റിപ്പയർ വേണം', 'Needs repair']] };
const POWER: Spec = { k: 'power', ml: 'പ്രവർത്തനം', en: 'Runs on', opts: [['കറന്റ്', 'Electric'], ['പെട്രോൾ', 'Petrol'], ['ഡീസൽ', 'Diesel'], ['ബാറ്ററി', 'Battery'], ['കൈകൊണ്ട്', 'Manual']] };
const OPERATOR: Spec = { k: 'operator', ml: 'ഓപ്പറേറ്റർ', en: 'Operator', opts: [['ഓപ്പറേറ്റർ കൂടെ വരും', 'Comes with operator'], ['മെഷീൻ മാത്രം', 'Machine only'], ['രണ്ടും പറ്റും', 'Either']] };
const DEPOSIT: Spec = { k: 'deposit', ml: 'ഡെപ്പോസിറ്റ് ₹', en: 'Deposit ₹', num: true, ph: '500' };
const BRING: Spec = { k: 'bring', ml: 'എത്തിക്കൽ', en: 'Delivery', opts: [['ഞങ്ങൾ എത്തിക്കും', 'We bring it'], ['വന്ന് എടുക്കണം', 'Pick up yourself']] };
/** What people ask about each big thing, tool and machine. */
export const SPECS: Partial<Record<ListingCat, Spec[]>> = {
  property: [
    { k: 'type', ml: 'തരം', en: 'Type', opts: [['സ്ഥലം', 'Land'], ['വീട്', 'House'], ['ഫ്ലാറ്റ്', 'Flat'], ['കട / ഓഫീസ്', 'Shop / office'], ['റൂം / ഹോസ്റ്റൽ', 'Room / hostel'], ['തോട്ടം / വയൽ', 'Farm / paddy']] },
    { k: 'land', ml: 'സ്ഥലം (സെന്റ്)', en: 'Land (cents)', num: true, ph: '10' },
    { k: 'sqft', ml: 'വീടിന്റെ വലിപ്പം (sq ft)', en: 'Built area (sq ft)', num: true, ph: '1200' },
    { k: 'bed', ml: 'കിടപ്പുമുറി', en: 'Bedrooms', opts: [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5+', '5+']] },
    { k: 'road', ml: 'വഴി', en: 'Road', opts: [['കാർ പോകും', 'Car road'], ['ഓട്ടോ പോകും', 'Auto road'], ['നടവഴി', 'Footpath']] },
  ],
  car: [YEAR, FUEL, KM, OWNERS, { k: 'gear', ml: 'ഗിയർ', en: 'Gear', opts: [['മാനുവൽ', 'Manual'], ['ഓട്ടോമാറ്റിക്', 'Automatic']] }],
  bike: [YEAR, KM, OWNERS, { ...FUEL, opts: [['പെട്രോൾ', 'Petrol'], ['ഇലക്ട്രിക്', 'Electric']] }],
  mobile: [{ k: 'age', ml: 'എത്ര പഴക്കം', en: 'How old', opts: [['പുതിയത് (box)', 'New (boxed)'], ['1 വർഷത്തിൽ താഴെ', 'Under 1 year'], ['1–2 വർഷം', '1–2 years'], ['2 വർഷത്തിൽ കൂടുതൽ', 'Over 2 years']] },
    { k: 'ram', ml: 'RAM / Storage', en: 'RAM / storage', ph: '6GB / 128GB' }, { k: 'bill', ml: 'ബിൽ / box ഉണ്ടോ', en: 'Bill / box', opts: [['ബില്ലും boxഉം ഉണ്ട്', 'Bill and box'], ['ബിൽ മാത്രം', 'Bill only'], ['ഇല്ല', 'None']] }, STATE],
  electronics: [YEAR, STATE],
  furniture: [STATE],
  tools: [STATE, POWER, DEPOSIT, BRING],
  machines: [OPERATOR, POWER, STATE, DEPOSIT, BRING],
};
const specText = (s: Spec, v: string, lang: 'ml' | 'en') => {
  const o = s.opts?.find((x) => x[0] === v || x[1] === v);
  const t = o ? (lang === 'ml' ? o[0] : o[1]) : v;
  if (s.k === 'deposit') return `${lang === 'ml' ? 'ഡെപ്പോസിറ്റ്' : 'Deposit'} ₹${Number(v).toLocaleString('en-IN')}`;
  return s.k === 'km' ? `${Number(v).toLocaleString('en-IN')} km` : s.k === 'land' ? `${t} ${lang === 'ml' ? 'സെന്റ്' : 'cents'}` : s.k === 'sqft' ? `${t} sq ft` : s.k === 'bed' ? `${t} ${lang === 'ml' ? 'കിടപ്പുമുറി' : 'bedroom'}` : t;
};
/** The details of a big thing, as small tags. */
export function Specs({ l, lang }: { l: Pick<Listing, 'category' | 'specs'>; lang: 'ml' | 'en' }) {
  const list = (SPECS[l.category] ?? []).filter((s) => l.specs?.[s.k]);
  if (!list.length) return null;
  return <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>{list.map((s) => <span key={s.k} className="badge grey">{specText(s, l.specs![s.k], lang)}</span>)}</span>;
}
/** All photos of an item, side by side (shown when it has more than one). */
export function Photos({ l }: { l: Pick<Listing, 'photo' | 'photos' | 'title'> }) {
  const all = [l.photo, ...(l.photos ?? [])].filter(Boolean) as string[];
  if (all.length < 2) return null;
  const st: CSSProperties = { width: '80%', maxWidth: 320, aspectRatio: '4 / 3' };
  return (
    <div className="row nowrap" style={{ gap: 6, overflowX: 'auto', scrollSnapType: 'x mandatory' }}>
      {all.map((p, i) => <img key={i} src={p} alt={`${l.title} ${i + 1}`} style={{ ...st, objectFit: 'cover', borderRadius: 12, flex: 'none', scrollSnapAlign: 'start' }} />)}
    </div>
  );
}
const lakh = (n: number, L: (a: string, b: string) => string) =>
  n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} ${L('കോടി', 'crore')}` : `₹${+(n / 1e5).toFixed(2)} ${L('ലക്ഷം', 'lakh')}`;
const UNITS: [string, string][] = [['മാസം', 'month'], ['സെന്റ്', 'cent'], ['ലിറ്റർ', 'litre'], ['കിലോ', 'kg'], ['എണ്ണം', 'piece'], ['ഡസൻ', 'dozen'], ['ദിവസം', 'day'], ['മണിക്കൂർ', 'hour'], ['പാക്കറ്റ്', 'packet']];

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
/** Current fees set by the owner in Business panel → Settings. */
export function usePay() {
  const { api } = useApp();
  const [s] = useLoad(() => api.getPaySettings(), []);
  return s ?? DEFAULT_PAY;
}
export function priceText(l: Pick<Listing, 'price' | 'unit'>, L: (a: string, b: string) => string) {
  if (!l.price) return L('വില ചോദിക്കുക', 'Ask the price');
  return (l.price >= 1e5 ? lakh(l.price, L) : rupees(l.price)) + (l.unit ? ` / ${l.unit}` : '');
}

/** Everyone's items for sale / rent / wanted in the panchayat being viewed (and nearby). Only sellers whose free period or weekly fee is active are shown. */
export function Market() {
  const { cat } = useParams();
  const nav = useNavigate();
  const { api, profile, reachIds, villages, lang, L, pair } = useApp();
  const [sp] = useSearchParams();
  const [kind, setKind] = useState<ListingKind | ''>(() => ((LISTING_KINDS as string[]).includes(sp.get('kind') ?? '') ? (sp.get('kind') as ListingKind) : ''));
  const [onlyPin, setOnlyPin] = useState(false);
  const [q, setQ] = useState('');
  const [allCats, setAllCats] = useState(false);
  const near = useNear();
  const [stats, setStats] = useState<Record<string, RatingStat>>({});
  const [list, reload, err] = useLoad(async () => {
    const all = await api.listListings(reachIds);
    const uids = [...new Set(all.map((l) => l.sellerUid))];
    const sellers = await api.listSellers(uids);
    api.getRatingStats('shop', uids).then(setStats).catch(() => undefined);
    const ok = new Set(sellers.filter((s) => sellerActive(s)).map((s) => s.uid));
    return all.filter((l) => ok.has(l.sellerUid));
  }, [reachIds.join(',')]);
  const sel = (LISTING_CATS as string[]).includes(cat ?? '') ? (cat as ListingCat) : null;
  // Nearest first: same PIN code, then by distance from my PIN area.
  const words = q.trim().toLowerCase();
  const rows = nearFirst((list ?? []).filter((l) => (!sel || l.category === sel) && (!kind || l.kind === kind)
    && (!words || `${l.title} ${l.note ?? ''} ${ITEM_LABEL[l.category][0]} ${ITEM_LABEL[l.category][1]}`.toLowerCase().includes(words))), near.pin, near.point)
    .filter((r) => !onlyPin || r.same);
  const count = (c: ListingCat) => (list ?? []).filter((l) => l.category === c && (!kind || l.kind === kind)).length;

  const tile = (c: ListingCat) => (
    <button key={c} className="cattile" onClick={() => nav(`/market/c/${c}`, { replace: true })}>
      <span aria-hidden>{ITEM_LABEL[c][2]}</span>
      <span>{lang === 'ml' ? ITEM_LABEL[c][0] : ITEM_LABEL[c][1]}</span>
      {list && count(c) > 0 && <b className="num">{count(c)}</b>}
    </button>
  );
  const shown = sel ? [] : kind === 'rent' ? RENT_CATS : allCats ? LISTING_CATS : FIRST_CATS;

  return (
    <Screen title={L('വാങ്ങാം · വിൽക്കാം · വാടക', 'Buy · Sell · Rent')} back={false} nav
      right={<Link to="/market/my" className="btn sm outline" style={{ whiteSpace: 'nowrap' }}><Wallet size={16} aria-hidden /> {L('എന്റേത്', 'Mine')}</Link>}>
      <label className="input row nowrap" htmlFor="mq" style={{ minHeight: 48, gap: 10 }}>
        <Search size={18} color="var(--grey)" aria-hidden />
        <input id="mq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('എന്താണ് വേണ്ടത്? ഉദാ: Swift, പാൽ, വീട്', 'What do you need? e.g. Swift, milk, house')}
          style={{ border: 0, outline: 0, flex: 1, minWidth: 0, fontSize: 16, background: 'transparent' }} />
        {q && <button className="iconbtn" aria-label={L('മായ്ക്കുക', 'Clear')} onClick={() => setQ('')} style={{ width: 32, height: 32 }}><X size={16} /></button>}
      </label>
      <div className="tabs" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }} role="group" aria-label={L('ഏത് തരം', 'Which kind')}>
        {(['', ...LISTING_KINDS] as const).map((k) => (
          <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => { setKind(k); if (k === 'rent' && sel && !RENT_CATS.includes(sel)) nav('/market', { replace: true }); }} style={{ padding: '0 2px', lineHeight: 1.2 }}>
            {k ? (lang === 'ml' ? KIND_SHORT[k][0] : KIND_SHORT[k][1]) : L('എല്ലാം', 'All')}
          </button>
        ))}
      </div>
      {kind === 'rent' && !sel && (
        <Link to="/market/sell?kind=rent&cat=tools" className="notice" style={{ color: 'inherit' }}>
          <span aria-hidden style={{ fontSize: 22 }}>🛠️</span>
          <span className="stack grow" style={{ gap: 0 }}>
            <b>{L('പണിയായുധങ്ങളും മെഷീനുകളും വാടകയ്ക്ക്', 'Tools and machines for rent')}</b>
            <span className="small">{L('ഡ്രിൽ, ഏണി, കോൺക്രീറ്റ് മിക്സർ, ടില്ലർ, ജനറേറ്റർ… നിങ്ങളുടേത് വാടകയ്ക്ക് കൊടുക്കാൻ ഇവിടെ തൊടുക ›', 'Drill, ladder, concrete mixer, tiller, generator… Tap here to rent out yours ›')}</span>
          </span>
        </Link>
      )}
      {sel ? (
        <div className="row nowrap between" style={{ gap: 8 }}>
          <b style={{ fontSize: 18 }}>{ITEM_LABEL[sel][2]} {lang === 'ml' ? ITEM_LABEL[sel][0] : ITEM_LABEL[sel][1]}</b>
          <button className="btn sm outline" onClick={() => nav('/market', { replace: true })}><X size={16} aria-hidden /> {L('എല്ലാ വിഭാഗവും', 'All categories')}</button>
        </div>
      ) : (
        <div className="catgrid">
          {shown.map(tile)}
          {kind !== 'rent' && <button className="cattile more" onClick={() => setAllCats(!allCats)} aria-expanded={allCats}>
            <span aria-hidden>{allCats ? '▲' : '▼'}</span><span>{allCats ? L('കുറച്ച് കാണിക്കുക', 'Show fewer') : L('കൂടുതൽ', 'More')}</span>
          </button>}
        </div>
      )}
      {list && (
        <div className="row between" style={{ gap: 8 }}>
          <span className="section" style={{ margin: 0 }}>{L(`${rows.length} എണ്ണം`, `${rows.length} items`)}</span>
          <PinOnlyChip on={onlyPin} set={setOnlyPin} />
        </div>
      )}
      {err && <LoadError retry={reload} />}
      {!list && !err && <Loading />}
      {rows.map(({ x: l, same, d }) => (
        <div key={l.id} className="card" style={{ display: 'block' }}>
          <Link to={`/item/${l.id}`} className="row nowrap" style={{ alignItems: 'flex-start', gap: 12, color: 'inherit' }}>
            {l.photo
              ? <img src={l.photo} alt="" style={{ width: 76, height: 76, objectFit: 'cover', borderRadius: 12, flex: 'none' }} />
              : <span style={{ width: 76, height: 76, borderRadius: 12, background: '#f1f1ec', display: 'grid', placeItems: 'center', fontSize: 34, flex: 'none' }}>{ITEM_LABEL[l.category][2]}</span>}
            <span className="stack grow" style={{ minWidth: 0 }}>
              <span className="row" style={{ gap: 6 }}>
                {(l.morePhotos ?? 0) > 0 && <span className="badge grey">📷 {1 + l.morePhotos!}</span>}
                <span className={l.kind === 'buy' ? 'badge warn' : 'badge'}>{pair(KIND_LABEL[l.kind])}</span>
                <span className="muted small">{lang === 'ml' ? ITEM_LABEL[l.category][0] : ITEM_LABEL[l.category][1]}</span>
                {bookable(l) && units(l) > 1 && <span className="badge grey">{L(`${units(l)} എണ്ണം`, `${units(l)} units`)}</span>}
              </span>
              <b style={{ fontSize: 16 }}>{l.title}</b>
              <b style={{ color: 'var(--green-dark)' }}>{priceText(l, L)}</b>
              <Specs l={l} lang={lang} />
              {l.note && <span className="small">{l.note}</span>}
              <span className="row small" style={{ gap: 8 }}><StatStars s={stats[l.sellerUid]} /><NearTag same={same} d={d} /></span>
              <span className="muted small">{l.sellerName}{l.ward ? ` · ${wardLabel(villages.find((v) => v.id === l.villageId), l.ward, lang)}` : ''} · {timeAgo(l.createdAt, lang)}</span>
            </span>
          </Link>
          <div className="spacer" />
          <CallWhatsApp phone={l.phone} text={L(`നമസ്കാരം, ഗ്രാമസേവയിൽ "${l.title}" കണ്ടു.`, `Hello, I saw "${l.title}" on Gramaseva.`)} />
          {bookable(l) && <><div className="spacer" /><BookButton l={l} /></>}
          {l.kind !== 'buy' && !isBig(l.category) && !bookable(l) && <><div className="spacer" /><OrderButton to={l.sellerUid} kind="listing" listingId={l.id} label={l.kind === 'rent' ? L('വാടകയ്ക്ക് ചോദിക്കുക', 'Ask to rent') : L('ഓർഡർ ചെയ്യുക', 'Order')} /></>}
          <p className="row between small" style={{ marginTop: 8, gap: 8 }}>
            <Link to={`/item/${l.id}`} className="link">{isBig(l.category) || l.kind === 'buy' ? L('മുഴുവൻ കാണുക ›', 'See all ›') : `★ ${L('റിവ്യൂ', 'Reviews')}`}</Link>
            {l.sellerUid !== profile?.uid && <span>
              <Link to="/market/report" className="muted" state={{ id: l.id, title: l.title, sellerUid: l.sellerUid, sellerName: l.sellerName, villageId: l.villageId }}>⚑ {L('പരാതി', 'Report')}</Link>
              {' · '}<BlockButton uid={l.sellerUid} name={l.shopName || l.sellerName} onDone={reload} />
            </span>}
          </p>
        </div>
      ))}
      {rows.some(({ x }) => isBig(x.category)) && <p className="muted small center">{L('വീട്, സ്ഥലം, വാഹനം: ആധാരം, RC, ബിൽ എന്നിവ നേരിട്ട് കണ്ട് ഉറപ്പാക്കിയ ശേഷം മാത്രം പണം കൊടുക്കുക. മുൻകൂർ പണം അയയ്ക്കരുത്.', 'House, land, vehicles: pay only after seeing the deed, RC or bill in person. Never send money in advance.')}</p>}
      {rows.some(({ x }) => isTool(x.category) && x.kind === 'rent') && <p className="muted small center">{L('പണിയായുധം / മെഷീൻ: എടുക്കുമ്പോൾ പ്രവർത്തിപ്പിച്ച് നോക്കുക. ഡെപ്പോസിറ്റ്, തിരിച്ചു കൊടുക്കേണ്ട സമയം, ഇന്ധനം ആര് എന്നിവ മുൻകൂട്ടി പറഞ്ഞ് ഉറപ്പിക്കുക.', 'Tools and machines: test it when you pick it up. Agree on the deposit, return time and who pays for fuel before you take it.')}</p>}
      {list && rows.length === 0 && (
        <Empty icon={<ShoppingBasket size={28} />} text={q || sel || kind ? L('ഇതിൽ ഒന്നും കിട്ടിയില്ല. മറ്റൊരു വിഭാഗമോ വാക്കോ നോക്കൂ.', 'Nothing found. Try another category or word.') : L('ഇവിടെ ഇതുവരെ ഒന്നുമില്ല. താഴെയുള്ള പച്ച button അമർത്തി നിങ്ങൾക്ക് വിൽക്കാനുള്ളത് ചേർക്കൂ.', 'Nothing here yet. Tap the green button below to add something.')}>
          {(q || sel || kind) && <button className="btn outline" onClick={() => { setQ(''); setKind(''); if (sel) nav('/market'); }}>{L('തിരച്ചിൽ മായ്ക്കുക', 'Clear search')}</button>}
        </Empty>
      )}
      <div style={{ height: 56 }} aria-hidden />
      <Link to={`/market/sell?${new URLSearchParams({ ...(sel ? { cat: sel } : {}), ...(kind === 'rent' ? { kind } : {}) })}`} className="fab"><Plus size={22} aria-hidden /> {L('വിൽക്കാൻ / വാടകയ്ക്ക് ഇടുക', 'Sell or rent out')}</Link>
    </Screen>
  );
}

/** Report an item for sale to the village coordinator (Google Play asks for this on anything users post). */
export function ReportListing() {
  const { api, profile, L, toast } = useApp();
  const nav = useNavigate();
  const item = useLocation().state as { id: string; title: string; sellerUid: string; sellerName: string; villageId: string } | null;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!item || !profile) return <Navigate to="/market" replace />;
  const reasons = [L('തട്ടിപ്പ് / വ്യാജം', 'Scam or fake'), L('വിൽക്കാൻ പാടില്ലാത്ത സാധനം', 'Not allowed to be sold'), L('മോശം വാക്കോ ചിത്രമോ', 'Offensive words or photo'), L('മറ്റുള്ളവ', 'Something else')];
  async function send() {
    if (!item || !profile) return;
    setBusy(true);
    try {
      await api.createReport({
        reportedBy: profile.uid, reporterName: profile.name, againstId: item.sellerUid, againstName: `${item.sellerName} · ${item.title}`,
        listingId: item.id, villageId: item.villageId, reason, status: 'open', createdAt: Date.now(),
      });
      toast(L('പരാതി Village Coordinator-ന് അയച്ചു', 'Report sent to the village coordinator'));
      nav(-1);
    } catch (e) {
      console.error(e);
      toast(L('അയയ്ക്കാൻ പറ്റിയില്ല', "Couldn't send"));
      setBusy(false);
    }
  }
  return (
    <Screen title={L('പരാതി നൽകുക', 'Report an item')} sub={item.title}>
      {reasons.map((r) => <button key={r} className={'chip' + (reason === r ? ' on' : '')} style={{ justifyContent: 'flex-start', minHeight: 48 }} onClick={() => setReason(r)}>{r}</button>)}
      <div className="spacer" />
      <button className="btn block danger" disabled={!reason || busy} onClick={send}>{L('പരാതി അയയ്ക്കുക', 'Send report')}</button>
    </Screen>
  );
}

/** The seller record for the signed-in user, creating it (with the free period) on first use. */
async function ensureSeller(api: ReturnType<typeof useApp>['api'], profile: NonNullable<ReturnType<typeof useApp>['profile']>): Promise<Seller> {
  const s = await api.getSeller(profile.uid);
  if (s) return s;
  const pay = await api.getPaySettings();
  const now = Date.now();
  const ns: Seller = { uid: profile.uid, name: profile.name, phone: profile.phone, villageId: profile.villageId, freeUntil: now + Math.min(30, pay.freeDays) * 86400000, paidUntil: 0, createdAt: now };
  await api.createSeller(ns);
  return ns;
}

export function SellForm() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const startKind: ListingKind = (LISTING_KINDS as string[]).includes(sp.get('kind') ?? '') ? (sp.get('kind') as ListingKind) : 'sell';
  const askedCat = (LISTING_CATS as string[]).includes(sp.get('cat') ?? '') ? (sp.get('cat') as ListingCat) : null;
  const startCat: ListingCat = askedCat && (startKind !== 'rent' || RENT_CATS.includes(askedCat)) ? askedCat : startKind === 'rent' ? 'tools' : 'milk';
  const startUnit = isBig(startCat) ? (startCat === 'property' && startKind === 'rent' ? 'മാസം' : '') : startKind === 'rent' || isTool(startCat) ? 'ദിവസം' : 'ലിറ്റർ';
  const nav = useNavigate();
  const { api, profile, provider, village, homeVillage, lang, L, pair, toast } = useApp();
  const home = homeVillage ?? village;
  const [l, setL] = useState<Omit<Listing, 'id'> | null>(null);
  const [seller] = useLoad(async () => {
    if (!profile) return null;
    if (id) {
      const full = await api.getListing(id);
      const mine = full?.sellerUid === profile.uid ? full : null;
      if (mine) { const { id: _i, ...rest } = mine; void _i; setL(rest); }
    } else {
      setL({ villageId: profile.villageId, sellerUid: profile.uid, sellerName: profile.name, phone: profile.phone, ...(profile.ward ? { ward: profile.ward } : {}), kind: startKind, category: startCat, title: '', price: 0, unit: lang === 'ml' ? startUnit : UNITS.find((u) => u[0] === startUnit)?.[1] ?? startUnit, active: true, inStock: true,
        ...(provider?.shopName ? { shopName: provider.shopName } : {}), ...(provider ? { lat: provider.lat, lng: provider.lng } : profile.pinLat != null ? { lat: profile.pinLat, lng: profile.pinLng } : {}),
        ...(profile.pincode ? { pincode: profile.pincode } : {}), createdAt: Date.now() });
    }
    return api.getSeller(profile.uid);
  }, [id ?? '']);
  const [busy, setBusy] = useState(false);
  const pay = usePay();
  if (!profile || !l) return <Screen title={L('സാധനം ചേർക്കുക', 'Add an item')}><Loading /></Screen>;
  const set = <K extends keyof typeof l>(k: K, v: (typeof l)[K]) => setL({ ...l, [k]: v });
  const unitFor = (ml: string) => (lang === 'ml' ? ml : UNITS.find((u) => u[0] === ml)?.[1] ?? ml);
  const big = isBig(l.category);
  const multi = manyPhotos(l.category);
  const specs = SPECS[l.category] ?? [];
  const setSpec = (k: string, v: string) => setL({ ...l, specs: { ...l.specs, [k]: v } });
  const pics = [l.photo, ...(l.photos ?? [])].filter(Boolean) as string[];
  const setPics = (p: string[]) => setL({ ...l, photo: p[0] ?? '', photos: p.slice(1) });
  const HINT: Partial<Record<ListingCat, [string, string]>> = {
    property: ['ഉദാ: 10 സെന്റ് സ്ഥലവും 3 മുറി വീടും', 'e.g. 10 cents with a 3-bedroom house'], car: ['ഉദാ: Maruti Swift VXi', 'e.g. Maruti Swift VXi'],
    bike: ['ഉദാ: Honda Activa 6G', 'e.g. Honda Activa 6G'], mobile: ['ഉദാ: Samsung Galaxy M34', 'e.g. Samsung Galaxy M34'],
    electronics: ['ഉദാ: LG ഫ്രിഡ്ജ് 260 ലിറ്റർ', 'e.g. LG fridge 260 litre'], furniture: ['ഉദാ: തേക്ക് കട്ടിൽ', 'e.g. Teak cot'],
    tools: ['ഉദാ: Bosch ഡ്രിൽ മെഷീൻ / 20 അടി ഏണി / വെൽഡിങ് സെറ്റ്', 'e.g. Bosch drill / 20 ft ladder / welding set'],
    machines: ['ഉദാ: കോൺക്രീറ്റ് മിക്സർ / ടില്ലർ / ജനറേറ്റർ / പുല്ലുവെട്ടി', 'e.g. Concrete mixer / tiller / generator / grass cutter'],
  };
  const active = seller === null || sellerActive(seller); // new sellers start free
  const play = isPlayApp();

  async function save() {
    if (!profile || !l || busy) return;
    setBusy(true);
    try {
      const s = await ensureSeller(api, profile);
      const clean = { ...l, title: l.title.trim(), note: l.note?.trim() || undefined };
      if (!clean.note) delete clean.note;
      if (!clean.photo) delete clean.photo;
      if (!clean.ward) delete clean.ward;
      // Only the details asked for this category, and only filled ones.
      const keep = new Set((SPECS[clean.category] ?? []).map((s) => s.k));
      const specs = Object.fromEntries(Object.entries(clean.specs ?? {}).map(([k, v]) => [k, v.trim().slice(0, 40)]).filter(([k, v]) => keep.has(k) && v));
      if (Object.keys(specs).length) clean.specs = specs; else delete clean.specs;
      clean.photos = manyPhotos(clean.category) ? clean.photos ?? [] : [];
      if (bookable(clean)) clean.qty = Math.max(1, Math.min(50, clean.qty ?? 1)); else delete clean.qty;
      if (isBig(clean.category)) { delete clean.inStock; delete clean.lat; delete clean.lng; }
      await api.saveListing({ ...clean, ...(id ? { id } : {}) });
      toast(sellerActive(s) ? L('സേവ് ചെയ്തു — എല്ലാവർക്കും കാണാം', 'Saved — everyone can see it') : L('സേവ് ചെയ്തു. പുതുക്കിയാൽ എല്ലാവർക്കും കാണാം.', 'Saved. Everyone sees it once renewed.'));
      nav('/market/my', { replace: true });
    } catch (e) { console.error(e); toast(L('സേവ് ചെയ്യാൻ പറ്റിയില്ല', "Couldn't save")); } finally { setBusy(false); }
  }

  return (
    <Screen title={id ? L('മാറ്റം വരുത്തുക', 'Edit item') : L('സാധനം ചേർക്കുക', 'Add an item')}>
      {seller === null && <div className="notice">{play ? L(`ആദ്യ ${pay.freeDays} ദിവസം free!`, `First ${pay.freeDays} days free!`) : L(`ആദ്യ ${pay.freeDays} ദിവസം free! പിന്നീട് ആഴ്ചയിൽ ₹${pay.sellerFee} മാത്രം.`, `First ${pay.freeDays} days free! Then only ₹${pay.sellerFee} a week.`)}</div>}
      {seller && !active && <div className="notice warn">{L('നിങ്ങളുടെ free / പണമടച്ച സമയം കഴിഞ്ഞു. പുതുക്കിയാൽ മാത്രം മറ്റുള്ളവർക്ക് കാണാം.', 'Your free / paid time is over. Others see your items again once it is renewed.')} {play ? L('പുതുക്കാൻ Gramaseva പ്രതിനിധിയെ നേരിട്ട് കാണുക.', 'Meet a Gramaseva representative in person to renew.') : <Link className="link" to="/pay?for=seller">{L('Pay ചെയ്യുക', 'Pay')}</Link>}</div>}
      <label>{L('എന്ത് ചെയ്യാനാണ്?', 'What do you want to do?')}</label>
      <div className="chips">{LISTING_KINDS.map((k) => <button key={k} className={'chip' + (l.kind === k ? ' on' : '')} onClick={() => setL({ ...l, kind: k, ...(l.category === 'property' ? { unit: k === 'rent' ? unitFor('മാസം') : '' } : {}), ...(k === 'rent' && !RENT_CATS.includes(l.category) ? { category: 'tools' as ListingCat, unit: unitFor('ദിവസം') } : {}), ...(k === 'rent' && isTool(l.category) ? { unit: unitFor('ദിവസം') } : {}) })}>{pair(KIND_LABEL[k])}</button>)}</div>
      <label htmlFor="cat">{L('വിഭാഗം', 'Category')}</label>
      <select id="cat" className="input" value={l.category} onChange={(e) => { const c = e.target.value as ListingCat; setL({ ...l, category: c, unit: isBig(c) ? (c === 'property' && l.kind === 'rent' ? unitFor('മാസം') : '') : isTool(c) && l.kind === 'rent' ? unitFor('ദിവസം') : l.unit || unitFor('ലിറ്റർ') }); }}>
        {catsFor(l.kind).map((c) => <option key={c} value={c}>{ITEM_LABEL[c][2]} {lang === 'ml' ? ITEM_LABEL[c][0] : ITEM_LABEL[c][1]}</option>)}
      </select>
      <label htmlFor="title">{L('എന്താണ്? (ചെറുതായി)', 'What is it? (short)')}</label>
      <input id="title" className="input" maxLength={80} value={l.title} onChange={(e) => set('title', e.target.value)} placeholder={HINT[l.category] ? L(...HINT[l.category]!) : L('ഉദാ: നാടൻ പശുവിൻ പാൽ / കസേര 50 എണ്ണം', 'e.g. Fresh cow milk / 50 chairs')} />
      {specs.length > 0 && (
        <div className="grid2">
          {specs.map((s) => (
            <span key={s.k} className="stack"><label htmlFor={`sp-${s.k}`}>{L(s.ml, s.en)}</label>
              {s.opts
                ? <select id={`sp-${s.k}`} className="input" value={l.specs?.[s.k] ?? ''} onChange={(e) => setSpec(s.k, e.target.value)}><option value="">—</option>{s.opts.map(([ml, en]) => <option key={ml} value={ml}>{lang === 'ml' ? ml : en}</option>)}</select>
                : <input id={`sp-${s.k}`} className="input" inputMode={s.num ? 'numeric' : undefined} maxLength={s.num ? 7 : 30} placeholder={s.ph} value={l.specs?.[s.k] ?? ''} onChange={(e) => setSpec(s.k, s.num ? e.target.value.replace(/\D/g, '') : e.target.value)} />}
            </span>
          ))}
        </div>
      )}
      {bookable(l) && (<>
        <label htmlFor="qty">{L('ഇത് എത്ര എണ്ണം ഉണ്ട്?', 'How many of these do you have?')}</label>
        <input id="qty" className="input" inputMode="numeric" maxLength={2} value={l.qty ?? 1} onChange={(e) => set('qty', Math.min(50, Number(e.target.value.replace(/\D/g, '')) || 1))} />
        <span className="muted small">{L('ആളുകൾ തീയതിയും സമയവും തിരഞ്ഞെടുത്ത് ബുക്ക് ചെയ്യും. എല്ലാം ബുക്ക് ആയ സമയം "ഫുൾ" എന്ന് കാണിക്കും. വാടക "ദിവസം" ആണെങ്കിൽ ദിവസക്കണക്കിനും "മണിക്കൂർ" ആണെങ്കിൽ മണിക്കൂർ കണക്കിനും ബുക്ക് ചെയ്യാം.', 'People pick a date and time to book. When all of them are booked, that time shows as "Full". Rent per day is booked by the day; rent per hour by the hour.')}</span>
      </>)}
      <div className="row nowrap">
        <span className="grow stack"><label htmlFor="price">{L('വില ₹ (0 = ചോദിക്കുക)', 'Price ₹ (0 = ask)')}</label>
          <input id="price" className="input" inputMode="numeric" maxLength={10} value={l.price || ''} onChange={(e) => set('price', Number(e.target.value.replace(/\D/g, '')) || 0)} />
          {l.price >= 1e5 && <span className="small muted">{priceText({ price: l.price }, L)}</span>}</span>
        <span className="grow stack"><label htmlFor="unit">{L('ഓരോ', 'Per')}</label>
          <select id="unit" className="input" value={l.unit ?? ''} onChange={(e) => set('unit', e.target.value)}>
            <option value="">—</option>
            {UNITS.map(([ml, en]) => <option key={ml} value={lang === 'ml' ? ml : en}>{lang === 'ml' ? ml : en}</option>)}
          </select></span>
      </div>
      <label htmlFor="note">{L('കൂടുതൽ വിവരം (വേണമെങ്കിൽ)', 'More details (optional)')}</label>
      <textarea id="note" className="input" rows={3} maxLength={300} value={l.note ?? ''} onChange={(e) => set('note', e.target.value)} placeholder={big ? L('ഉദാ: നല്ല കണ്ടീഷൻ, insurance ഉണ്ട്, വില കുറച്ച് തരാം', 'e.g. Good condition, insured, price negotiable') : L('ഉദാ: രാവിലെ 7 മണിക്ക് വീട്ടിൽ എത്തിക്കും', 'e.g. Delivered home at 7 am')} />
      {(home?.wards?.length ?? 0) > 0 && (<>
        <label htmlFor="ward">{L('വാർഡ്', 'Ward')}</label>
        <select id="ward" className="input" value={l.ward ?? ''} onChange={(e) => set('ward', e.target.value)}>
          <option value="">—</option>
          {sortedWards(home, lang).map((w) => <option key={w.no} value={String(w.no)}>{lang === 'ml' ? w.name : w.nameEn}</option>)}
        </select>
      </>)}
      {multi ? (<>
        <label>{L(`ഫോട്ടോകൾ (${pics.length}/4)`, `Photos (${pics.length}/4)`)}</label>
        {pics.length > 0 && <div className="row nowrap" style={{ gap: 6, overflowX: 'auto' }}>
          {pics.map((p, i) => (
            <span key={i} style={{ position: 'relative', flex: 'none' }}>
              <img src={p} alt="" style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 10 }} />
              <button className="iconbtn" aria-label={L('ഫോട്ടോ മാറ്റുക', 'Remove photo')} onClick={() => setPics(pics.filter((_, j) => j !== i))}
                style={{ position: 'absolute', top: 2, right: 2, width: 28, height: 28, background: '#fff' }}><X size={14} /></button>
            </span>
          ))}
        </div>}
        {pics.length < 4 && <label className="btn outline">
          <Camera size={18} aria-hidden /> {L('ഫോട്ടോ ചേർക്കുക', 'Add a photo')}
          <input type="file" accept="image/*" multiple hidden onChange={async (e) => {
            const fs = [...(e.target.files ?? [])].slice(0, 4 - pics.length);
            e.target.value = '';
            if (fs.length) setPics([...pics, ...(await Promise.all(fs.map((f) => compressImage(f, 640, 0.55))))]);
          }} />
        </label>}
      </>) : (<>
        <label className="btn outline">
          <Camera size={18} aria-hidden /> {l.photo ? L('ഫോട്ടോ മാറ്റുക', 'Change photo') : L('ഫോട്ടോ ചേർക്കുക (വേണമെങ്കിൽ)', 'Add a photo (optional)')}
          <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) set('photo', await compressImage(f, 480, 0.55)); }} />
        </label>
        {l.photo && <img src={l.photo} alt="" style={{ width: '100%', borderRadius: 12 }} />}
      </>)}
      {l.kind === 'sell' && !big && !isTool(l.category) && (<>
        <label>{L('സ്റ്റോക്ക്', 'Stock')}</label>
        <div className="chips">
          <button className={'chip' + (l.inStock !== false ? ' on' : '')} onClick={() => set('inStock', true)}>{L('ഉണ്ട്', 'In stock')}</button>
          <button className={'chip' + (l.inStock === false ? ' on' : '')} onClick={() => set('inStock', false)}>{L('തീർന്നു', 'Out of stock')}</button>
        </div>
        <button className="btn outline" onClick={async () => { try { const p = await getPosition(); setL({ ...l, lat: p.lat, lng: p.lng }); toast(L('Location ചേർത്തു', 'Location added')); } catch { toast(L('Location കിട്ടിയില്ല', "Couldn't get location")); } }}>
          📍 {l.lat != null ? L('സാധനം എടുക്കേണ്ട location ഉണ്ട് ✓ (വീണ്ടും എടുക്കുക)', 'Pick-up location set ✓ (take again)') : L('സാധനം എടുക്കേണ്ട സ്ഥലത്തെ location ചേർക്കുക (ഡെലിവറി ചാർജിന്)', 'Add the pick-up location (for the delivery charge)')}
        </button>
        {l.price > 0 && <p className="muted small">{L('വില ചേർത്താൽ ഈ സാധനം "കട" ഭാഗത്ത് cart-ൽ ചേർത്ത് ഓർഡർ ചെയ്യാൻ പറ്റും.', 'With a price, this item appears in the Shop where people add it to a cart and order.')}</p>}
      </>)}
      <button className="btn block" disabled={busy || l.title.trim().length < 2} onClick={save}>{L('സേവ് ചെയ്യുക', 'Save')}</button>
      <p className="muted small">{L('നിങ്ങളുടെ പേരും ഫോൺ നമ്പറും ഈ പരസ്യത്തോടൊപ്പം എല്ലാവർക്കും കാണാം.', 'Your name and phone number are shown with this item to everyone.')}</p>
      {big && <p className="muted small">{L('വീട്, സ്ഥലം, വാഹനം: വാങ്ങുന്നവർ നേരിട്ട് വിളിക്കും. ആധാരം, RC, ബിൽ എന്നിവ നേരിട്ട് കണ്ട് ഉറപ്പാക്കിയ ശേഷം മാത്രം പണം കൊടുക്കുക.', 'House, land, vehicles: buyers call you directly. Pay only after seeing the deed, RC or bill in person.')}</p>}
    </Screen>
  );
}

const sellerStatus = (s: Seller | null, L: (a: string, b: string) => string, lang: 'ml' | 'en') => {
  if (!s) return L('ഇതുവരെ ഒന്നും ചേർത്തിട്ടില്ല. തുടക്കത്തിൽ free.', 'Nothing added yet. It starts free.');
  const until = Math.max(s.freeUntil, s.paidUntil);
  const d = prettyDate(new Date(until).toISOString().slice(0, 10), lang);
  if (until <= Date.now()) return L(`സമയം കഴിഞ്ഞു (${d}). ആഴ്ച fee അടയ്ക്കുക.`, `Expired on ${d}. Please pay the weekly fee.`);
  return s.paidUntil > s.freeUntil ? L(`പണമടച്ചു — ${d} വരെ`, `Paid until ${d}`) : L(`Free — ${d} വരെ`, `Free until ${d}`);
};

/** The user's own items, seller status, ads and payments. */
export function MyMarket() {
  const nav = useNavigate();
  const { api, profile, lang, L, pair, toast } = useApp();
  const [data, reload, err] = useLoad(async () => {
    if (!profile) return null;
    const [seller, items, ads, pays] = await Promise.all([api.getSeller(profile.uid), api.listMyListings(profile.uid), api.listMyAds(profile.uid), api.listMyPayments(profile.uid)]);
    return { seller, items, ads, pays };
  }, [profile?.uid ?? '']);
  const pay = usePay();
  if (!profile) return null;
  const active = sellerActive(data?.seller);
  const play = isPlayApp();
  const pendingSeller = data?.pays.some((p) => p.purpose === 'seller' && p.status === 'pending');

  return (
    <Screen title={L('എന്റെ കട', 'My shop')} sub={L('എന്റെ സാധനങ്ങൾ, പരസ്യം, ഡെലിവറി ബോയ്സ്', 'My items, ads, delivery people')}>
      {err && <LoadError retry={reload} />}
      {!data && !err && <Loading />}
      {data && (<>
        <div className="grid2">
          <Link to="/market/sell" className="btn block">+ {L('സാധനം ചേർക്കുക', 'Add item')}</Link>
          <Link to="/orders" className="btn block outline">🛒 {L('ഓർഡറുകൾ', 'Orders')}</Link>
          {data.items.some(bookable) && <Link to="/rentals?tab=owner" className="btn block outline">📅 {L('വാടക ബുക്കിംഗുകൾ', 'Rental bookings')}</Link>}
        </div>
        <div className="card" style={{ display: 'block' }}>
          <b>{play ? L('വിൽപ്പന കാലാവധി', 'Selling period') : L(`വിൽപ്പനക്കാരൻ — ആഴ്ച ₹${pay.sellerFee}`, `Seller — ₹${pay.sellerFee} a week`)}</b>
          <p className={active ? 'small' : 'small'} style={{ color: active ? 'var(--green-dark)' : 'var(--red)', margin: '4px 0 8px' }}>{sellerStatus(data.seller, L, lang)}</p>
          {pendingSeller && <div className="notice warn">{L('നിങ്ങളുടെ payment പരിശോധിക്കുകയാണ്.', 'Your payment is being checked.')}</div>}
          {data.seller && play && !active && <p className="small muted">{L('പുതുക്കാൻ Gramaseva പ്രതിനിധിയെ നേരിട്ട് കാണുക.', 'Meet a Gramaseva representative in person to renew.')}</p>}
          {data.seller && !play && <Link to="/pay?for=seller" className="btn outline block"><Wallet size={18} aria-hidden /> {L('ആഴ്ച fee അടയ്ക്കുക', 'Pay weekly fee')}</Link>}
        </div>

        <div className="row between"><span className="section">{L('എന്റെ സാധനങ്ങൾ', 'My items')}</span><Link to="/market/sell" className="link">+ {L('ചേർക്കുക', 'Add')}</Link></div>
        {data.items.length === 0 && <p className="muted small">{L('ഒന്നും ചേർത്തിട്ടില്ല.', 'Nothing added yet.')}</p>}
        {data.items.map((l) => (
          <div key={l.id} className="card" style={{ flexWrap: 'wrap' }}>
            <span style={{ fontSize: 28 }}>{ITEM_LABEL[l.category][2]}</span>
            <span className="stack grow" style={{ minWidth: 0 }}>
              <b>{l.title}</b>
              <span className="muted small">{pair(KIND_LABEL[l.kind])} · {priceText(l, L)}</span>
              <span className="small" style={{ color: l.active && active ? 'var(--green-dark)' : 'var(--muted)' }}>
                {!l.active ? L('മറച്ചിരിക്കുന്നു', 'Hidden') : active ? L('എല്ലാവർക്കും കാണാം', 'Visible to everyone') : L('Fee അടച്ചാൽ കാണാം', 'Visible after paying')}
              </span>
            </span>
            <button className="btn sm outline" onClick={async () => { await api.saveListing({ ...l, active: !l.active }); reload(); }}>{l.active ? L('മറയ്ക്കുക', 'Hide') : L('കാണിക്കുക', 'Show')}</button>
            <button className="iconbtn" aria-label={L('മാറ്റുക', 'Edit')} onClick={() => nav(`/market/edit/${l.id}`)}><Pencil size={18} /></button>
            <button className="btn sm danger" aria-label={L('നീക്കം ചെയ്യുക', 'Remove')} onClick={async () => { if (confirm(L(`"${l.title}" നീക്കം ചെയ്യണോ? ഇത് ഇനി ആർക്കും കാണില്ല.`, `Remove "${l.title}"? Nobody will see it any more.`))) { await api.deleteListing(l.id); toast(L('സാധനം നീക്കം ചെയ്തു', 'Item removed')); reload(); } }}><Trash2 size={16} aria-hidden /> {L('നീക്കുക', 'Remove')}</button>
          </div>
        ))}

        <MyDeliveryBoys />

        <div className="row between"><span className="section">{L('എന്റെ പരസ്യങ്ങൾ (കടകൾക്ക്)', 'My ads (for shops)')}</span><Link to="/ads/new" className="link">+ {L('പരസ്യം', 'Ad')}</Link></div>
        {data.ads.length === 0 && <p className="muted small">{play ? L('കടയുടെ പരസ്യം home screen-ൽ എല്ലാവർക്കും കാണിക്കാം.', 'Show your shop ad on everyone\'s home screen.') : L(`കടയുടെ പരസ്യം home screen-ൽ എല്ലാവർക്കും കാണിക്കാം — ആഴ്ചയിൽ ₹${pay.adFee}.`, `Show your shop ad on everyone's home screen — ₹${pay.adFee} a week.`)}</p>}
        {data.ads.map((a) => <AdRow key={a.id} a={a} pays={data.pays} reload={reload} />)}

        {data.pays.length > 0 && <span className="section">{L('എന്റെ payments', 'My payments')}</span>}
        {data.pays.map((p) => <PayRow key={p.id} p={p} />)}
      </>)}
    </Screen>
  );
}

/** Delivery people who joined (approved by the owner) near this shop — newest first, with call buttons. */
function MyDeliveryBoys() {
  const { api, reachIds, villages, lang, L } = useApp();
  const [list, reload, err] = useLoad(() => api.listDeliveryBoys(reachIds), [reachIds.join(',')]);
  const active = (list ?? []).filter((b) => boyActive(b)).sort((a, b) => Number(b.available) - Number(a.available) || b.createdAt - a.createdAt);
  const waiting = (list ?? []).filter((b) => b.status === 'pending').length;
  return (<>
    <div className="row between"><span className="section">🛵 {L('ചേർന്ന ഡെലിവറി ബോയ്സ്', 'Delivery people who joined')} {list ? `(${active.length})` : ''}</span><Link to="/delivery/boys" className="link small">{L('എല്ലാം ›', 'All ›')}</Link></div>
    {err && <LoadError retry={reload} />}
    {list && active.length === 0 && <p className="muted small">{L('ഇതുവരെ ആരും ചേർന്നിട്ടില്ല. ആരെങ്കിലും ചേർന്ന് approve ആയാൽ ഇവിടെ കാണും.', 'Nobody has joined yet. They show here once approved.')}</p>}
    {waiting > 0 && <p className="muted small">{L(`${waiting} പേർ കൂടി approval കാത്തിരിക്കുന്നു.`, `${waiting} more waiting for approval.`)}</p>}
    {active.slice(0, 6).map((b) => (
      <div key={b.uid} className="card" style={{ display: 'block' }}>
        <div className="row between nowrap">
          <b>{b.name}{Date.now() - b.createdAt < 7 * 86400000 && <span className="badge warn" style={{ marginLeft: 6 }}>{L('പുതിയത്', 'New')}</span>}</b>
          <span className={b.available ? 'badge' : 'badge grey'}>{b.available ? L('ലഭ്യം', 'Available') : L('ഓഫ്', 'Off')}</span>
        </div>
        <div className="small muted">{wardLabel(villages.find((v) => v.id === b.villageId), b.ward ?? '', lang) || ''}{b.area ? ` · ${b.area}` : ''}</div>
        <div className="row" style={{ marginTop: 8 }}>
          <a className="btn sm" href={telHref(b.phone)}><Phone size={16} aria-hidden /> {L('വിളിക്കുക', 'Call')}</a>
        </div>
      </div>
    ))}
  </>);
}

function AdRow({ a, pays, reload }: { a: Ad; pays: Payment[]; reload: () => void }) {
  const { api, lang, L, toast } = useApp();
  const live = a.status === 'live' && a.until > Date.now();
  const waiting = pays.some((p) => p.adId === a.id && p.status === 'pending');
  const play = isPlayApp();
  return (
    <div className="card">
      <Megaphone size={24} color="var(--green)" aria-hidden />
      <span className="stack grow" style={{ minWidth: 0 }}>
        <b>{a.title}</b>
        <span className="small" style={{ color: live ? 'var(--green-dark)' : 'var(--muted)' }}>
          {live ? L(`Live — ${prettyDate(new Date(a.until).toISOString().slice(0, 10), lang)} വരെ`, `Live until ${prettyDate(new Date(a.until).toISOString().slice(0, 10), lang)}`)
            : waiting ? L('Payment പരിശോധിക്കുകയാണ്', 'Payment being checked')
            : a.status === 'rejected' ? L('നിരസിച്ചു', 'Rejected') : play ? L('Gramaseva team ബന്ധപ്പെട്ട ശേഷം live ആകും', 'Goes live after the Gramaseva team contacts you') : L('Pay ചെയ്താൽ live ആകും', 'Goes live after payment')}
        </span>
      </span>
      {!waiting && !play && <Link className="btn sm" to={`/pay?for=ad&id=${a.id}`}>{live ? L('നീട്ടുക', 'Extend') : 'Pay'}</Link>}
      <button className="iconbtn" aria-label={L('ഡിലീറ്റ്', 'Delete')} onClick={async () => { if (confirm(L('ഡിലീറ്റ് ചെയ്യണോ?', 'Delete this?'))) { await api.deleteAd(a.id); toast(L('ഡിലീറ്റ് ചെയ്തു', 'Deleted')); reload(); } }}><Trash2 size={18} /></button>
    </div>
  );
}

export function PayRow({ p, extra }: { p: Payment; extra?: React.ReactNode }) {
  const { lang, L } = useApp();
  const badge = p.status === 'approved' ? 'badge' : p.status === 'pending' ? 'badge warn' : 'badge bad';
  return (
    <div className="card">
      <span className="stack grow" style={{ minWidth: 0 }}>
        <b>{rupees(p.amount)} · {p.purpose === 'seller' ? L('വിൽപ്പന fee', 'Seller fee') : L('പരസ്യം', 'Ad')} · {p.weeks} {L('ആഴ്ച', p.weeks > 1 ? 'weeks' : 'week')}</b>
        <span className="muted small">UTR: {p.utr} · {timeAgo(p.createdAt, lang)}</span>
        {extra}
      </span>
      <span className={badge}>{p.status === 'approved' ? L('ശരിയായി', 'Approved') : p.status === 'pending' ? L('പരിശോധനയിൽ', 'Pending') : L('നിരസിച്ചു', 'Rejected')}</span>
    </div>
  );
}

export function AdForm() {
  const nav = useNavigate();
  const { api, profile, provider, L, toast } = useApp();
  const [a, setA] = useState({ name: provider?.shopName ?? '', title: '', text: '', photo: '' });
  const [busy, setBusy] = useState(false);
  const play = isPlayApp();
  const pay = usePay();
  if (!profile) return null;
  async function save() {
    if (!profile || busy) return;
    setBusy(true);
    try {
      const id = await api.createAd({
        villageId: profile.villageId, uid: profile.uid, name: a.name.trim(), phone: profile.phone, title: a.title.trim(), text: a.text.trim(),
        ...(a.photo ? { photo: a.photo } : {}), status: 'pending', until: 0, createdAt: Date.now(),
      });
      if (play) toast(L('പരസ്യം സേവ് ചെയ്തു. Gramaseva team ബന്ധപ്പെടും.', 'Ad saved. The Gramaseva team will contact you.'));
      nav(play ? '/market/my' : `/pay?for=ad&id=${id}`, { replace: true });
    } catch (e) { console.error(e); toast(L('സേവ് ചെയ്യാൻ പറ്റിയില്ല', "Couldn't save")); } finally { setBusy(false); }
  }
  return (
    <Screen title={L('കടയുടെ പരസ്യം', 'Shop advertisement')}>
      <div className="notice">{play ? L('പരസ്യം എല്ലാവരുടെയും home screen-ൽ കാണിക്കും. Gramaseva team ബന്ധപ്പെട്ട് ഉറപ്പാക്കിയാൽ live ആകും.', "Your ad shows on everyone's home screen. It goes live once the Gramaseva team contacts you and confirms.")
        : L(`പരസ്യം എല്ലാവരുടെയും home screen-ൽ കാണിക്കും. ആഴ്ചയിൽ ₹${pay.adFee}. Pay ചെയ്ത് admin ശരിയാക്കിയാൽ live ആകും.`, `Your ad shows on everyone's home screen. ₹${pay.adFee} a week. It goes live once you pay and the admin confirms.`)}</div>
      <label htmlFor="an">{L('കടയുടെ പേര്', 'Shop name')}</label>
      <input id="an" className="input" maxLength={60} value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} />
      <label htmlFor="at">{L('തലക്കെട്ട്', 'Headline')}</label>
      <input id="at" className="input" maxLength={70} value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} placeholder={L('ഉദാ: ഓണം ഓഫർ — എല്ലാ തുണിക്കും 20% കിഴിവ്', 'e.g. Onam offer — 20% off on all clothes')} />
      <label htmlFor="ax">{L('വിവരം', 'Details')}</label>
      <textarea id="ax" className="input" rows={3} maxLength={250} value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} />
      <label className="btn outline">
        <Camera size={18} aria-hidden /> {a.photo ? L('ഫോട്ടോ മാറ്റുക', 'Change photo') : L('ഫോട്ടോ / poster ചേർക്കുക', 'Add a photo / poster')}
        <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setA({ ...a, photo: await compressImage(f, 720, 0.58) }); }} />
      </label>
      {a.photo && <img src={a.photo} alt="" style={{ width: '100%', borderRadius: 12 }} />}
      <button className="btn block" disabled={busy || a.name.trim().length < 2 || a.title.trim().length < 3} onClick={save}>{play ? L('സേവ് ചെയ്യുക', 'Save') : L('തുടരുക — Pay ചെയ്യാൻ', 'Continue to payment')}</button>
    </Screen>
  );
}

/** UPI payment: open the UPI app with the amount filled in, then type the transaction id (UTR) so the owner can check it. */
export function Pay() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { api, profile, L, toast } = useApp();
  const purpose = sp.get('for') === 'ad' ? 'ad' : sp.get('for') === 'delivery' ? 'delivery' : 'seller';
  const adId = sp.get('id') ?? '';
  const [settings] = useLoad(() => api.getPaySettings(), []);
  const [weeks, setWeeks] = useState(purpose === 'ad' ? 1 : 4);
  const [utr, setUtr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  if (isPlayApp()) return <Screen title="Pay"><div className="notice">{L('ഈ app-ൽ നിന്ന് പണമടയ്ക്കാൻ പറ്റില്ല.', 'Payments are not available in this app.')}</div></Screen>;
  if (!settings) return <Screen title="Pay"><Loading kind="detail" /></Screen>;
  const fee = purpose === 'ad' ? settings.adFee : purpose === 'delivery' ? settings.deliveryFee : settings.sellerFee;
  const amount = fee * weeks;
  const note = `Gramaseva ${purpose} ${weeks}w`;
  const upi = `upi://pay?pa=${encodeURIComponent(settings.upiId)}&pn=${encodeURIComponent(settings.payeeName)}&am=${amount}.00&cu=INR&tn=${encodeURIComponent(note)}`;
  const utrOk = /^[A-Za-z0-9]{6,40}$/.test(utr.trim());

  async function submit() {
    if (!profile || busy) return;
    setBusy(true);
    try {
      await api.createPayment({
        uid: profile.uid, name: profile.name, phone: profile.phone, villageId: profile.villageId, purpose, ...(purpose === 'ad' ? { adId } : {}),
        weeks, amount, utr: utr.trim(), status: 'pending', createdAt: Date.now(),
      });
      toast(L('നന്ദി! Payment പരിശോധിച്ച ശേഷം active ആകും.', 'Thank you! It becomes active once the payment is checked.'));
      nav(purpose === 'delivery' ? '/delivery' : '/market/my', { replace: true });
    } catch (e) { console.error(e); toast(L('അയയ്ക്കാൻ പറ്റിയില്ല. Fee മാറിയിരിക്കാം — page വീണ്ടും തുറക്കുക.', "Couldn't send. The fee may have changed — reopen this page.")); } finally { setBusy(false); }
  }

  return (
    <Screen title={purpose === 'ad' ? L('പരസ്യത്തിന് Pay ചെയ്യുക', 'Pay for the ad') : purpose === 'delivery' ? L('ഡെലിവറി fee അടയ്ക്കുക', 'Pay the delivery fee') : L('വിൽപ്പന fee അടയ്ക്കുക', 'Pay the seller fee')}>
      {!settings.upiId ? <div className="notice bad">{L('Admin ഇതുവരെ UPI ID ചേർത്തിട്ടില്ല. കുറച്ചു കഴിഞ്ഞ് ശ്രമിക്കുക.', "The admin hasn't added a UPI ID yet. Please try later.")}</div> : (<>
        <label>{L('എത്ര ആഴ്ചത്തേക്ക്?', 'For how many weeks?')}</label>
        <div className="chips">{(purpose === 'ad' ? [1, 2, 4] : [1, 4, 12]).map((w) => (
          <button key={w} className={'chip' + (weeks === w ? ' on' : '')} onClick={() => setWeeks(w)}>{w} {L('ആഴ്ച', w > 1 ? 'weeks' : 'week')} · {rupees(fee * w)}</button>
        ))}</div>
        <div className="card" style={{ display: 'block', textAlign: 'center' }}>
          <div className="muted small">{L('അടയ്ക്കേണ്ടത്', 'Amount')}</div>
          <div style={{ fontSize: 34, fontWeight: 700 }}>{rupees(amount)}</div>
        </div>
        <a className="btn block" href={upi}>{L('1. GPay / PhonePe / Paytm-ൽ Pay ചെയ്യുക', '1. Pay with GPay / PhonePe / Paytm')}</a>
        <label htmlFor="utr">{L('2. Pay ചെയ്ത ശേഷം UPI Transaction ID / UTR (12 അക്കം) ഇവിടെ നൽകുക', '2. After paying, enter the UPI transaction ID / UTR (12 digits)')}</label>
        <input id="utr" className="input" value={utr} onChange={(e) => setUtr(e.target.value.replace(/\s/g, ''))} placeholder="ഉദാ: 432112345678" />
        <button className="btn block" disabled={busy || !utrOk} onClick={submit}>{L('3. അയയ്ക്കുക', '3. Send')}</button>
        <p className="muted small">{L('Admin bank-ൽ പരിശോധിച്ച് ശരിയാക്കിയാൽ ഉടൻ active ആകും. തെറ്റായ ID നൽകിയാൽ നിരസിക്കും.', 'Active as soon as the admin checks it in the bank. Wrong IDs are rejected.')}</p>
      </>)}
    </Screen>
  );
}

/** Live shop ads on the home screen. */
export function AdStrip() {
  const { api, reachIds, L } = useApp();
  const [ads] = useLoad(() => api.listLiveAds(reachIds), [reachIds.join(',')]);
  if (!ads?.length) return null;
  return (
    <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4, scrollSnapType: 'x mandatory' }}>
      {ads.slice(0, 8).map((a) => (
        <div key={a.id} className="card" style={{ display: 'block', minWidth: '85%', scrollSnapAlign: 'start', padding: 0, overflow: 'hidden' }}>
          {a.photo && <img src={a.photo} alt="" style={{ width: '100%', maxHeight: 170, objectFit: 'cover', display: 'block' }} />}
          <div style={{ padding: 12 }}>
            <span className="badge grey">{L('പരസ്യം', 'Ad')}</span> <b>{a.name}</b>
            <div style={{ fontWeight: 700, margin: '4px 0' }}>{a.title}</div>
            {a.text && <div className="small">{a.text}</div>}
            <div className="spacer" />
            <CallWhatsApp phone={a.phone} text={L(`നമസ്കാരം, ഗ്രാമസേവയിൽ നിങ്ങളുടെ പരസ്യം കണ്ടു: ${a.title}`, `Hello, I saw your ad on Gramaseva: ${a.title}`)} />
          </div>
        </div>
      ))}
    </div>
  );
}

export const weeksLeft = (until: number) => Math.max(0, Math.ceil((until - Date.now()) / WEEK));
