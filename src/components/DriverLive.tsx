// For providers, on every screen: new requests arrive by themselves, and an accepted ride shares the phone's position.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../lib/app';
import { useShareLocation } from '../screens/Delivery';
import { rideIsNow } from '../screens/Ride';
import { isShop, type Booking } from '../types';

interface Live { open: Booking[]; rides: string[]; share: ReturnType<typeof useShareLocation> }
const Ctx = createContext<Live>({ open: [], rides: [], share: {} });
export const useDriverLive = () => useContext(Ctx);

export function DriverLive({ children }: { children: ReactNode }) {
  const { api, provider, L, toast } = useApp();
  const [open, setOpen] = useState<Booking[]>([]);
  const [, tick] = useState(0);
  const say = useRef((_: Booking) => {});
  say.current = (b) => {
    toast(L(`പുതിയ request: ${b.customerName}`, `New request: ${b.customerName}`));
    try { navigator.vibrate?.([300, 150, 300]); } catch { /* not supported */ }
  };
  const uid = provider && !isShop(provider.category) ? provider.uid : '';
  useEffect(() => {
    setOpen([]);
    if (!uid) return;
    let known: Set<string> | null = null;
    return api.watchOpenBookings('providerId', uid, (list) => {
      const fresh = known ? list.find((b) => b.status === 'requested' && !known!.has(b.id)) : undefined;
      known = new Set(list.map((b) => b.id));
      setOpen(list);
      if (fresh) say.current(fresh);
    });
  }, [api, uid]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(t); }, []);
  const rides = open.filter((b) => b.type === 'ride' && b.status === 'accepted' && rideIsNow(b)).map((b) => b.id);
  const share = useShareLocation(rides, 'ride');
  const { pathname } = useLocation();
  return (
    <Ctx.Provider value={{ open, rides, share }}>
      {rides.length > 0 && pathname !== '/work' && (
        <Link to="/work" className="demobar" style={{ display: 'block', background: share.error ? '#c62828' : 'var(--green-dark)', color: '#fff' }}>
          📍 {share.error ? L('Location കിട്ടുന്നില്ല. ഇവിടെ അമർത്തുക', 'No location. Tap here') : L('യാത്രക്കാരന് നിങ്ങളുടെ live location കാണാം ›', 'Your passenger can see your live location ›')}
        </Link>
      )}
      {children}
    </Ctx.Provider>
  );
}
