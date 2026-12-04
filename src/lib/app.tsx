import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Api, AuthUser } from '../data/api';
import type { Lang, Provider, UserProfile, Village, Ward } from '../types';
import { withBuiltin } from '../data/builtin';
import { districtWards, withKerala } from '../data/kerala';
import { hasPoint, km } from './util';
import { OWNER_EMAILS } from './owner';
import { withBlocks, type Blocked } from './block';
import { groupPanchayats, panchayatKey, type Panchayat } from './panchayat';

interface AppState {
  api: Api;
  lang: Lang;
  setLang: (l: Lang) => void;
  authUser: AuthUser | null;
  authReady: boolean;
  /** Signed in, but the profile couldn't be read (no internet). Not the same as having no profile. */
  loadFailed: boolean;
  retryLoad: () => void;
  profile: UserProfile | null;
  provider: Provider | null;
  villages: Village[];
  /** All panchayats (duplicates merged). */
  panchayats: Panchayat[];
  /** The panchayat being looked at now (home by default; anyone can switch to any panchayat). */
  view: Panchayat | null;
  /** Main record of the panchayat being looked at. */
  village: Village | null;
  /** Every village id in the panchayat being looked at. */
  viewIds: string[];
  /** viewIds plus villages within 20 km (for workers who travel from nearby panchayats). */
  reachIds: string[];
  /** The person's own (home) village. */
  homeVillage: Village | null;
  isHomeView: boolean;
  setView: (key: string | null) => void;
  refresh: () => Promise<void>;
  /** Block a person (with the name to show in the list) or unblock them (null). */
  setBlock: (uid: string, name: string | null) => Promise<void>;
  L: (ml: string, en: string) => string;
  pair: (p: [string, string]) => string;
  /** Load the ward list of this panchayat (it then appears in villages). */
  needWards: (villageId: string) => void;
  toast: (msg: string) => void;
  toastMsg: string | null;
}

const Ctx = createContext<AppState | null>(null);

const readLang = (): Lang | null => {
  try {
    const v = localStorage.getItem('gramaseva-lang');
    return v === 'ml' || v === 'en' ? v : null;
  } catch {
    return null;
  }
};

export function AppProvider({ api: raw, children }: { api: Api; children: ReactNode }) {
  const blocked = useRef<Blocked>({});
  const api = useMemo(() => withBlocks(raw, () => blocked.current), [raw]);
  const [lang, setLangState] = useState<Lang>(readLang() ?? 'ml');
  const [authUser, setAuthUser] = useState<AppState['authUser']>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadNo = useRef(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [baseVillages, setVillages] = useState<Village[]>([]);
  const [wards, setWards] = useState<Record<string, Ward[]>>({}); // by panchayat code
  const wardFiles = useRef(new Set<string>());
  const villages = useMemo(() => baseVillages.map((v) => (v.code && !v.wards?.length && wards[v.code]?.length ? { ...v, wards: wards[v.code], official: true } : v)), [baseVillages, wards]);
  const needWards = useCallback((id: string) => {
    const code = baseVillages.find((v) => v.id === id)?.code;
    const d = code?.slice(1, 3);
    if (!code || !d || wardFiles.current.has(d)) return;
    wardFiles.current.add(d);
    districtWards(code).then((w) => setWards((x) => ({ ...x, ...w }))).catch((e) => { console.error(e); wardFiles.current.delete(d); });
  }, [baseVillages]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [viewKey, setViewKey] = useState<string | null>(() => { try { return localStorage.getItem('gs-view'); } catch { return null; } });
  const setView = useCallback((k: string | null) => {
    setViewKey(k);
    try { if (k) localStorage.setItem('gs-view', k); else localStorage.removeItem('gs-view'); } catch { /* ignore */ }
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('gramaseva-lang', l); } catch { /* ignore */ }
  }, []);

  const loadFor = useCallback(async (u: AppState['authUser']) => {
    const [vs, p, pr] = await Promise.all([
      api.listVillages().catch(() => [] as Village[]).then(withBuiltin).then(withKerala),
      u ? api.getProfile(u.uid) : Promise.resolve(null),
      u ? api.getProvider(u.uid).catch(() => null) : Promise.resolve(null),
    ]);
    setVillages(vs);
    blocked.current = p?.blocked ?? {};
    // The app owner's login always works as super admin (full control).
    const owner = !!u?.email && OWNER_EMAILS.includes(u.email.toLowerCase());
    setProfile(p && owner && p.role !== 'superadmin' ? { ...p, role: 'superadmin', coordinatorOf: null } : p);
    setProvider(pr);
    if (p?.lang) setLang(p.lang);
  }, [api, setLang]);

  // authReady stays off until the profile is known, so nobody with an account is shown the new-user steps.
  const start = useCallback(async (u: AppState['authUser']) => {
    const n = ++loadNo.current;
    setAuthReady(false);
    setAuthUser(u);
    let failed = false;
    try { await loadFor(u); } catch (e) { console.error(e); failed = true; }
    if (n !== loadNo.current) return;
    setLoadFailed(failed);
    setAuthReady(true);
  }, [loadFor]);
  useEffect(() => api.onAuth(start), [api, start]);
  const retryLoad = useCallback(() => { void start(authUser); }, [start, authUser]);

  const refresh = useCallback(() => loadFor(authUser), [loadFor, authUser]);

  const myUid = profile?.uid;
  const setBlock = useCallback(async (uid: string, name: string | null) => {
    if (!myUid) return;
    await api.setBlocked(myUid, uid, name);
    const { [uid]: _old, ...rest } = blocked.current; void _old;
    const next = name === null ? rest : { ...rest, [uid]: name };
    blocked.current = next;
    setProfile((p) => (p ? { ...p, blocked: next } : p));
  }, [api, myUid]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((m) => (m === msg ? null : m)), 2600);
  }, []);

  const panchayats = useMemo(() => groupPanchayats(villages), [villages]);
  const homeVillage = villages.find((v) => v.id === profile?.villageId) ?? null;
  const homeKey = homeVillage ? panchayatKey(homeVillage) : null;
  const view = panchayats.find((p) => p.key === viewKey) ?? panchayats.find((p) => p.key === homeKey) ?? null;
  // The wards of my panchayat and the one being looked at load by themselves.
  const viewId = view?.main.id, homeId = homeVillage?.id;
  useEffect(() => { if (homeId) needWards(homeId); if (viewId) needWards(viewId); }, [needWards, homeId, viewId]);
  const reachIds = useMemo(() => {
    if (!view) return [];
    if (!hasPoint(view.main)) return view.ids;
    const near = villages
      .filter((v) => !view.ids.includes(v.id) && v.status === 'live' && hasPoint(v) && km(view.main, v) <= 20)
      .sort((a, b) => km(view.main, a) - km(view.main, b))
      .slice(0, 50)
      .map((v) => v.id);
    return [...view.ids, ...near];
  }, [view, villages]);

  const value = useMemo<AppState>(() => ({
    api, lang, setLang, authUser, authReady, loadFailed, retryLoad, profile, provider, villages,
    panchayats, view, village: view?.main ?? null, viewIds: view?.ids ?? [], reachIds, homeVillage,
    isHomeView: !!view && view.key === homeKey, setView,
    refresh, setBlock, needWards,
    L: (ml, en) => (lang === 'ml' ? ml : en),
    pair: (p) => (lang === 'ml' ? p[0] : p[1]),
    toast, toastMsg,
  }), [api, lang, setLang, authUser, authReady, loadFailed, retryLoad, profile, provider, villages, panchayats, view, reachIds, homeVillage, homeKey, setView, refresh, setBlock, needWards, toast, toastMsg]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

/** Load async data for a screen; returns [data, reload]. */
/** Ward list of a panchayat being chosen in a form. */
export function useWards(villageId?: string | null) {
  const { needWards } = useApp();
  useEffect(() => { if (villageId) needWards(villageId); }, [needWards, villageId]);
}

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): [T | undefined, () => void, boolean] {
  const [data, setData] = useState<T>();
  const [error, setError] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setError(false);
    fn().then((d) => alive && setData(d)).catch((e) => {
      console.error(e);
      if (alive) setError(true);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return [data, () => setN((x) => x + 1), error];
}
