// "Tell me on this phone": for drivers, workers and delivery people.
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../lib/app';

const supported = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;

export function NotifyCard() {
  const { api, lang, L } = useApp();
  const [perm, setPerm] = useState(() => (supported() ? Notification.permission : 'none'));
  const [state, setState] = useState<'' | 'busy' | 'on' | 'fail'>('');
  const register = useCallback(async () => {
    setState('busy');
    try { await api.notifyOn(lang); setState('on'); } catch (e) { console.error(e); setState('fail'); }
  }, [api, lang]);
  // Already allowed: keep the server's address of this phone fresh.
  useEffect(() => { if (perm === 'granted') void register(); }, [perm, register]);

  if (perm === 'none') {
    return <p className="muted small">🔔 {/iPhone|iPad/.test(navigator.userAgent)
      ? L('iPhone-ൽ അറിയിപ്പ് വരാൻ: Safari-യിൽ Share → "Add to Home Screen" ചെയ്ത് അവിടെ നിന്ന് തുറക്കുക.', 'For notifications on iPhone: in Safari tap Share → "Add to Home Screen" and open the app from there.')
      : L('ഈ browser-ൽ അറിയിപ്പ് വരില്ല. Chrome-ൽ തുറക്കുക.', "This browser can't show notifications. Open the app in Chrome.")}</p>;
  }
  if (perm === 'denied') {
    return <div className="notice bad">{L('അറിയിപ്പ് ഓഫ് ആണ്. Phone settings → Apps → Notifications-ൽ ഗ്രാമസേവയ്ക്ക് (അല്ലെങ്കിൽ Chrome-ന്) അനുമതി കൊടുക്കുക.', 'Notifications are off. Allow them for Gramaseva (or Chrome) in phone settings → Apps → Notifications.')}</div>;
  }
  if (perm === 'granted' && state !== 'fail') return state === 'on' ? <p className="muted small">🔔 {L('ഈ ഫോണിൽ അറിയിപ്പ് ഓൺ ആണ്', 'Notifications are on for this phone')} ✓</p> : null;
  return (
    <div className="notice warn" style={{ display: 'block' }}>
      <b>🔔 {L('പുതിയ ജോലി വന്നാൽ ഫോണിൽ അറിയിക്കട്ടെ?', 'Get told on this phone about new jobs?')}</b>
      <div className="small">{state === 'fail' ? L('ഓൺ ആക്കാൻ പറ്റിയില്ല. വീണ്ടും ശ്രമിക്കുക.', "Couldn't switch it on. Try again.") : L('App അടച്ചിരുന്നാലും അറിയിപ്പ് വരും.', 'Works even when the app is closed.')}</div>
      <button className="btn block" style={{ marginTop: 8 }} disabled={state === 'busy'} onClick={async () => {
        if (perm === 'granted') return void register();
        setPerm(await Notification.requestPermission());
      }}>{L('അറിയിപ്പ് ഓൺ ആക്കുക', 'Turn on notifications')}</button>
    </div>
  );
}
