// Phone notifications for new bookings and deliveries. Server: supabase/functions/notify.
import type { Lang } from '../types';

const SERVER = 'https://rsbvarrirfmwzwamnvzs.supabase.co/functions/v1/notify';
type Token = () => Promise<string | undefined>;

async function call(token: Token, body: object) {
  const t = await token();
  if (!t) throw new Error('not logged in');
  const r = await fetch(SERVER, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`notify ${r.status}`);
}

/** This phone gets the logged-in person's notifications from now on. */
export async function pushOn(token: Token, lang: Lang) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch(SERVER, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`notify ${r.status}`);
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ((await r.json()) as { key: string }).key });
  }
  await call(token, { do: 'on', sub: sub.toJSON(), lang });
}

/** Logout: the next person to use this phone must not see these notifications. all = every phone (account deleted). */
export async function pushOff(token: Token, all = false) {
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
    if (sub || all) {
      await Promise.race([call(token, { do: 'off', ...(all ? {} : { endpoint: sub!.endpoint }) }).catch((e) => console.error(e)), new Promise((r) => setTimeout(r, 4000))]);
      await sub?.unsubscribe();
    }
  } catch (e) { console.error(e); }
}

/** Tell the driver / worker / delivery person about a booking or delivery just saved. Never holds up the booking itself. */
export function pushSend(token: Token, kind: 'booking' | 'delivery', id: string) {
  call(token, { do: 'send', kind, id }).catch((e) => console.error(e));
}
