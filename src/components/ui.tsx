import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Armchair, Briefcase, BusFront, Croissant, Footprints, Gem, Pencil, Pill, Sailboat, Shirt, ShoppingBag, ShoppingCart, Smartphone, Store, Truck, UtensilsCrossed, Wrench, Bus, Car, CarTaxiFront, ClipboardList, Droplet, Flame, Flower2, Hammer, House, Landmark,
  MessageCircle, PartyPopper, AlertTriangle, Wifi, WifiOff, Phone, Sprout, Star, TreePalm, User, Wheat, Zap, ZapOff, Tag, type LucideIcon,
} from 'lucide-react';
import { useApp } from '../lib/app';
import type { Category, NewsCat } from '../types';
import { telHref, waHref } from '../lib/util';

export const CAT_ICON: Record<Category, { Icon: LucideIcon; color: string; bg: string }> = {
  plumbing: { Icon: Droplet, color: '#1565c0', bg: '#e3f0fc' },
  electrical: { Icon: Zap, color: '#a86b00', bg: '#fff3d6' },
  welding: { Icon: Flame, color: '#c62828', bg: '#fdecea' },
  coconut: { Icon: TreePalm, color: '#2e7d32', bg: '#e8f5e9' },
  farming: { Icon: Sprout, color: '#558b2f', bg: '#f0f7e6' },
  other: { Icon: Hammer, color: '#5c5c53', bg: '#efefe8' },
  auto: { Icon: CarTaxiFront, color: '#8a4b00', bg: '#fff3d6' },
  car4: { Icon: Car, color: '#1565c0', bg: '#e3f0fc' },
  car7: { Icon: Bus, color: '#2e7d32', bg: '#e8f5e9' },
  goods: { Icon: Truck, color: '#6d4c41', bg: '#efebe9' },
  traveller: { Icon: BusFront, color: '#00838f', bg: '#e0f7fa' },
  tourbus: { Icon: BusFront, color: '#ad1457', bg: '#fce4ec' },
  houseboat: { Icon: Sailboat, color: '#0277bd', bg: '#e1f5fe' },
  bakery: { Icon: Croissant, color: '#ef6c00', bg: '#fff3e0' },
  restaurant: { Icon: UtensilsCrossed, color: '#c62828', bg: '#fdecea' },
  furniture: { Icon: Armchair, color: '#6d4c41', bg: '#efebe9' },
  supermarket: { Icon: ShoppingCart, color: '#2e7d32', bg: '#e8f5e9' },
  dress: { Icon: Shirt, color: '#8e24aa', bg: '#f3e5f5' },
  footwear: { Icon: Footprints, color: '#5d4037', bg: '#efebe9' },
  ladies: { Icon: ShoppingBag, color: '#d81b60', bg: '#fce4ec' },
  medical: { Icon: Pill, color: '#00897b', bg: '#e0f2f1' },
  hardware: { Icon: Wrench, color: '#455a64', bg: '#eceff1' },
  stationery: { Icon: Pencil, color: '#1565c0', bg: '#e3f0fc' },
  mobile: { Icon: Smartphone, color: '#3949ab', bg: '#e8eaf6' },
  jewellery: { Icon: Gem, color: '#a86b00', bg: '#fff3d6' },
  shopother: { Icon: Store, color: '#5c5c53', bg: '#efefe8' },
};

export const NEWS_ICON: Record<NewsCat, { Icon: LucideIcon; bg: string }> = {
  panchayat: { Icon: Landmark, bg: '#1565c0' },
  outage: { Icon: ZapOff, bg: '#c62828' },
  festival: { Icon: PartyPopper, bg: '#8e5bd1' },
  obituary: { Icon: Flower2, bg: '#5c5c53' },
  jobs: { Icon: Briefcase, bg: '#a86b00' },
  farming: { Icon: Wheat, bg: '#2e7d32' },
};

export function CatIcon({ cat, size = 28 }: { cat: Category; size?: number }) {
  const { Icon, color, bg } = CAT_ICON[cat];
  return (
    <span className="ic" style={{ background: bg, color, width: size * 2, height: size * 2, borderRadius: size * 0.55, display: 'grid', placeItems: 'center', flex: 'none' }}>
      <Icon size={size} strokeWidth={2.2} aria-hidden />
    </span>
  );
}

/** Two rows of paddy-field hills drifting slowly behind a green header (decoration). */
export function Hills({ front = '#43a866', back = '#2e9150' }: { front?: string; back?: string }) {
  // One wave repeats every 390 units, so sliding the 200%-wide strip by half loops without a jump.
  const wave = 'M0 40 Q 97 5 195 40 T 390 40 T 585 40 T 780 40 V90 H0Z';
  return (
    <>
      <div className="hills back" aria-hidden><svg viewBox="0 0 780 90" preserveAspectRatio="none"><path d={wave} fill={back} /></svg></div>
      <div className="hills front" aria-hidden><svg viewBox="0 0 780 90" preserveAspectRatio="none"><path d={wave} fill={front} /></svg></div>
    </>
  );
}

export function Logo({ size = 96, inverse = false }: { size?: number; inverse?: boolean }) {
  const bg = inverse ? '#ffffff' : '#2e7d32';
  const fg = inverse ? '#2e7d32' : '#ffffff';
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label="Gramaseva">
      <rect width="200" height="200" rx="48" fill={bg} />
      <path d="M44 112 L100 62 L156 112" fill="none" stroke={fg} strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="62" y="108" width="76" height="52" rx="6" fill={fg} />
      <rect x="90" y="126" width="20" height="34" rx="4" fill={bg} />
      <path d="M138 66 C150 40 172 36 178 38 C168 46 160 58 150 72 Z" fill="#F9A825" />
      <path d="M138 66 C126 44 108 40 100 42 C112 48 122 58 132 72 Z" fill="#A5D6A7" />
    </svg>
  );
}

export function Screen({
  title, back = true, children, nav = false, right, sub,
}: { title?: ReactNode; back?: boolean | string; children: ReactNode; nav?: boolean; right?: ReactNode; sub?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <>
      {(title || back) && (
        <header className="appbar">
          {back && (
            <button className="iconbtn" aria-label="back" onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))}>
              <ArrowLeft size={24} />
            </button>
          )}
          <div className="grow">
            {title && <h1>{title}</h1>}
            {sub && <div className="sub">{sub}</div>}
          </div>
          {right}
        </header>
      )}
      <main className={'content' + (nav ? ' with-nav' : '')}>{children}</main>
      {nav && <BottomNav />}
    </>
  );
}

export function BottomNav({ badge = 0 }: { badge?: number }) {
  const { L } = useApp();
  const items: [string, LucideIcon, string][] = [
    ['/', House, L('ഹോം', 'Home')],
    ['/store', Store, L('കട', 'Shop')],
    ['/market', Tag, L('വാങ്ങാം വിൽക്കാം', 'Buy & sell')],
    ['/orders', ClipboardList, L('ഓർഡറുകൾ', 'Orders')],
    ['/profile', User, L('ഞാൻ', 'Me')],
  ];
  return (
    <nav className="bottomnav" aria-label="main">
      {items.map(([to, Icon, label]) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
          <Icon size={24} aria-hidden />
          {label}
          {to === '/orders' && badge > 0 && <span className="dotbadge">{badge}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

const AV_COLORS = ['#c8e6c9', '#ffe0b2', '#bbdefb', '#f8bbd0', '#d1c4e9', '#dcedc8'];
export function Avatar({ name, photo, size, className = '' }: { name: string; photo?: string; size?: 'lg'; className?: string }) {
  if (photo) return <img src={photo} alt={name} className={`avatar ${size ?? ''}`} style={{ objectFit: 'cover' }} />;
  const letter = [...name.trim()][0] ?? '?';
  const color = AV_COLORS[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AV_COLORS.length];
  return (
    <span className={`avatar ${size ?? ''} ${className}`} style={{ background: color }} aria-hidden>
      {letter}
    </span>
  );
}

export function StarRow({ value, count }: { value: number; count?: number }) {
  if (!count) return null;
  return (
    <span className="row nowrap" style={{ gap: 3 }}>
      <Star size={15} fill="#f9a825" color="#f9a825" aria-hidden />
      <b className="num">{value.toFixed(1)}</b>
      {count !== undefined && <span className="muted small num">({count})</span>}
    </span>
  );
}

export function CallButton({ phone, off }: { phone: string; off?: boolean }) {
  const { L } = useApp();
  if (!phone) return null; // the person chose not to share their number
  return (
    <a className={'callbtn' + (off ? ' off' : '')} href={telHref(phone)} aria-label={L('വിളിക്കുക', 'Call')} onClick={(e) => e.stopPropagation()}>
      <Phone size={22} aria-hidden />
    </a>
  );
}

export function CallWhatsApp({ phone, text }: { phone: string; text?: string }) {
  const { L } = useApp();
  return (
    <div className="row nowrap">
      <a className="btn grow" href={telHref(phone)}><Phone size={20} aria-hidden />{L('വിളിക്കുക', 'Call')}</a>
      <a className="btn wa grow" href={waHref(phone, text)} target="_blank" rel="noreferrer"><MessageCircle size={20} aria-hidden />WhatsApp</a>
    </div>
  );
}

/** True while the phone has a network connection; updates when it drops or comes back. */
export function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

/** True once `ms` have passed since the component appeared (used to say "taking longer than usual"). */
function useAfter(ms: number) {
  const [done, setDone] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDone(true), ms); return () => clearTimeout(t); }, [ms]);
  return done;
}

/** Grey shapes of what is coming. `list` = rows of cards, `grid` = product tiles, `detail` = one page. */
export function Skeleton({ kind = 'list', rows = 3 }: { kind?: 'list' | 'grid' | 'detail' | 'row'; rows?: number }) {
  if (kind === 'detail') {
    return (
      <div className="stack" aria-hidden>
        <div className="sk" style={{ height: 180, borderRadius: 16 }} />
        <div className="sk" style={{ height: 26, width: '45%' }} />
        <div className="sk" style={{ height: 16, width: '80%' }} />
        <div className="sk" style={{ height: 16, width: '60%' }} />
        <div className="sk" style={{ height: 52, borderRadius: 14, marginTop: 8 }} />
      </div>
    );
  }
  if (kind === 'grid' || kind === 'row') {
    return (
      <div className={kind === 'row' ? 'hscroll' : 'skgrid'} aria-hidden>
        {Array.from({ length: kind === 'row' ? 3 : rows * 2 }, (_, i) => (
          <div key={i} className="skcard" style={kind === 'row' ? { width: 150, flex: 'none' } : undefined}>
            <div className="sk" style={{ height: 96, borderRadius: 12 }} />
            <div className="sk" style={{ height: 14, width: '80%' }} />
            <div className="sk" style={{ height: 14, width: '50%' }} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="stack" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card skrow">
          <div className="sk" style={{ width: 52, height: 52, borderRadius: 14, flex: 'none' }} />
          <div className="grow stack" style={{ gap: 8 }}>
            <div className="sk" style={{ height: 16, width: `${70 - i * 12}%` }} />
            <div className="sk" style={{ height: 13, width: `${45 + i * 8}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Loading state: the shape of what is coming, and an honest note when it is slow or the phone is offline. */
export function Loading({ kind = 'list', rows }: { kind?: 'list' | 'grid' | 'detail' | 'row'; rows?: number }) {
  const { L } = useApp();
  const slow = useAfter(8000);
  const online = useOnline();
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="sr-only">{L('ലോഡ് ചെയ്യുന്നു…', 'Loading…')}</span>
      <Skeleton kind={kind} rows={rows} />
      {!online ? (
        <p className="small muted loadnote">{L('Internet ഇല്ല. കണക്ഷൻ കിട്ടുമ്പോൾ തനിയെ ലോഡ് ആകും.', "You're offline. This will load by itself when you're back online.")}</p>
      ) : slow && (
        <p className="small muted loadnote">{L('Network പതുക്കെയാണ്, കുറച്ചുകൂടി സമയം എടുക്കുന്നു…', 'Slow network. This is taking a little longer than usual…')}</p>
      )}
    </div>
  );
}

export function Empty({ icon, text, children }: { icon?: ReactNode; text: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <p>{text}</p>
      {children}
    </div>
  );
}

export function LoadError({ retry }: { retry: () => void }) {
  const { L } = useApp();
  const online = useOnline();
  // Try again by itself as soon as the connection comes back.
  useEffect(() => {
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [retry]);
  return (
    <div className={'notice ' + (online ? 'bad' : 'warn')} role="alert">
      {online ? <AlertTriangle size={20} aria-hidden style={{ flex: 'none' }} /> : <WifiOff size={20} aria-hidden style={{ flex: 'none' }} />}
      <span className="grow">
        {online
          ? L('വിവരങ്ങൾ എടുക്കാൻ പറ്റിയില്ല. നിങ്ങളുടെ data എല്ലാം സുരക്ഷിതമാണ്, വീണ്ടും ശ്രമിക്കൂ.', "Couldn't load this. Nothing you saved is lost. Please try again.")
          : L('Internet ഇല്ല. കണക്ഷൻ വന്നാൽ തനിയെ വീണ്ടും ശ്രമിക്കും.', "You're offline. We'll try again by ourselves when you're back online.")}
      </span>
      <button className="link" onClick={retry}>{L('വീണ്ടും ശ്രമിക്കുക', 'Try again')}</button>
    </div>
  );
}

/** Thin bar at the top while the phone is offline, and a short "back online" note when it returns. */
export function OfflineBar() {
  const { L } = useApp();
  const online = useOnline();
  const [back, setBack] = useState(false);
  const [wasOff, setWasOff] = useState(false);
  useEffect(() => {
    if (!online) { setWasOff(true); setBack(false); return; }
    if (!wasOff) return;
    setBack(true);
    const t = setTimeout(() => { setBack(false); setWasOff(false); }, 3000);
    return () => clearTimeout(t);
  }, [online, wasOff]);
  const show = !online || back;
  // Push the page down while the bar shows, so it never covers the title bar.
  useEffect(() => {
    document.documentElement.classList.toggle('netbar-on', show);
    return () => document.documentElement.classList.remove('netbar-on');
  }, [show]);
  if (!show) return null;
  return (
    <div className={'netbar' + (online ? ' ok' : '')} role="status" aria-live="polite">
      {online ? <Wifi size={16} aria-hidden /> : <WifiOff size={16} aria-hidden />}
      {online
        ? L('Internet തിരിച്ചു വന്നു', 'Back online')
        : L('Internet ഇല്ല · കണ്ടതെല്ലാം ഇവിടെ തന്നെയുണ്ട്, cart സേവ് ആണ്', "You're offline · what's on screen stays, your cart is saved")}
    </div>
  );
}
