// Phone notifications for drivers, workers and delivery people (Supabase Edge Function, project "gramaseva-notify").
// Deployed with verify_jwt off: people log in with Firebase, so the Firebase login is checked here instead.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5.9.6';
import webpush from 'npm:web-push@3.6.7';

const PROJECT = 'gramaseva-b2724';
const SITE = `https://${PROJECT}.web.app`;
const ORIGINS = [SITE, `https://${PROJECT}.firebaseapp.com`];
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
// Browsers' own push servers; nothing else may be called from here.
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[\w-]+\.notify\.windows\.com)$/;

/** The server's push keys. Made here on first use, so the private one never leaves the database. */
async function keys(): Promise<{ public: string; private: string }> {
  const read = async () => {
    const { data, error } = await db.from('push_key').select('public, private').maybeSingle();
    if (error) throw error;
    return data;
  };
  const have = await read();
  if (have) return have;
  const k = webpush.generateVAPIDKeys();
  await db.from('push_key').upsert({ id: 1, public: k.publicKey, private: k.privateKey }, { onConflict: 'id', ignoreDuplicates: true });
  return (await read())!;
}

type Doc = Record<string, string>;
/** Reads a record as the caller, so the app's own Firestore rules decide whether they may see it. */
async function record(path: string, id: string, token: string): Promise<{ d: Doc; age: number } | null> {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/${path}/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const j = await r.json();
  const d: Doc = {};
  for (const [k, v] of Object.entries(j.fields ?? {})) d[k] = String(Object.values(v as object)[0] ?? '');
  return { d, age: Date.now() - Date.parse(j.updateTime) };
}

const cut = (s: string, n = 80) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

async function send(kind: string, id: string, uid: string, token: string): Promise<number> {
  const delivery = kind === 'delivery';
  const r = await record(delivery ? 'deliveries' : 'bookings', id, token);
  // Only the person who just made the booking / handed over the order can send its notification.
  if (!r || r.age > 10 * 60000) return 0;
  const { d } = r;
  if (delivery ? d.shopUid !== uid || d.status !== 'assigned' : d.customerId !== uid || d.status !== 'requested') return 0;
  const to = delivery ? d.deliveryUid : d.providerId;
  const slot = delivery ? Math.floor(Date.now() / 600000) : 0;
  const { error } = await db.from('push_sent').insert({ id: `${kind}:${id}:${to}:${slot}` });
  if (error) return 0; // already sent
  const { data: subs } = await db.from('push_subs').select('*').eq('uid', to);
  if (!subs?.length) return 0;
  const k = await keys();
  const when = d.slot === 'now' ? ['ഇപ്പോൾ', 'now'] : [d.date, d.date];
  const text = (ml: boolean) => {
    if (delivery) return { title: ml ? '📦 പുതിയ ഡെലിവറി' : '📦 New delivery', body: cut(`${d.shopName}: ${d.items}`, 120) };
    const what = d.type === 'ride' ? `${cut(d.from, 50)} → ${cut(d.to, 50)}` : cut(d.details);
    return {
      title: d.type === 'ride' ? (ml ? '🛺 പുതിയ ഓട്ടം' : '🛺 New ride') : ml ? '🔧 പുതിയ പണി' : '🔧 New job',
      body: `${d.customerName} · ${when[ml ? 0 : 1]}\n${what}`,
    };
  };
  const done = await Promise.all(subs.map(async (s) => {
    try {
      const q = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...text(s.lang !== 'en'), url: delivery ? '/delivery' : '/work', tag: id }),
        { vapidDetails: { subject: SITE, publicKey: k.public, privateKey: k.private }, TTL: 3600, urgency: 'high' });
      const { 'Content-Length': _len, ...headers } = q.headers as Record<string, string>;
      const res = await fetch(q.endpoint, { method: 'POST', headers, body: q.body, redirect: 'error' });
      // The phone removed the app or switched notifications off.
      if (res.status === 404 || res.status === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
      if (!res.ok) console.error('push', res.status, cut(await res.text(), 200));
      return res.ok;
    } catch (e) { console.error(e); return false; }
  }));
  await db.from('push_sent').delete().lt('at', new Date(Date.now() - 2 * 86400000).toISOString());
  return done.filter(Boolean).length;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const headers = {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : SITE, Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400',
  };
  const answer = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    if (req.method === 'GET') return answer({ key: (await keys()).public });
    if (req.method !== 'POST') return answer({ error: 'method' }, 405);
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    let uid = '';
    try {
      const { payload } = await jwtVerify(token, jwks, { issuer: `https://securetoken.google.com/${PROJECT}`, audience: PROJECT, algorithms: ['RS256'] });
      uid = payload.sub ?? '';
    } catch { /* not logged in */ }
    if (!uid) return answer({ error: 'login' }, 401);

    const b = await req.json().catch(() => ({}));
    if (b.do === 'on') {
      const { endpoint, keys: k } = b.sub ?? {};
      if (typeof endpoint !== 'string' || endpoint.length > 1000 || typeof k?.p256dh !== 'string' || k.p256dh.length > 100 || typeof k?.auth !== 'string' || k.auth.length > 40) return answer({ error: 'sub' }, 400);
      const u = URL.canParse(endpoint) ? new URL(endpoint) : null;
      if (u?.protocol !== 'https:' || u.port || !PUSH_HOST.test(u.hostname)) return answer({ error: 'sub' }, 400);
      const { error } = await db.from('push_subs').upsert({ endpoint, uid, p256dh: k.p256dh, auth: k.auth, lang: b.lang === 'en' ? 'en' : 'ml', updated_at: new Date().toISOString() });
      if (error) throw error;
      // Keep a person's five newest phones.
      const { data } = await db.from('push_subs').select('endpoint').eq('uid', uid).order('updated_at', { ascending: false }).range(5, 50);
      if (data?.length) await db.from('push_subs').delete().in('endpoint', data.map((x) => x.endpoint));
      return answer({ ok: true });
    }
    if (b.do === 'off') {
      // One phone (logout), or every phone (account deleted).
      const q = db.from('push_subs').delete().eq('uid', uid);
      const { error } = await (typeof b.endpoint === 'string' ? q.eq('endpoint', b.endpoint) : q);
      if (error) throw error;
      return answer({ ok: true });
    }
    if (b.do === 'send' && (b.kind === 'booking' || b.kind === 'delivery') && typeof b.id === 'string' && /^[\w~-]{1,120}$/.test(b.id)) {
      return answer({ sent: await send(b.kind, b.id, uid, token) });
    }
    return answer({ error: 'request' }, 400);
  } catch (e) {
    console.error(e);
    return answer({ error: 'server' }, 500);
  }
});
