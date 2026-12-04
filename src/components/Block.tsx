// Blocking another person: their items, services and reviews are hidden, and they can't send orders, bookings or messages.
import { useState } from 'react';
import { Ban } from 'lucide-react';
import { useApp } from '../lib/app';
import { Empty, Screen } from './ui';

/** Block / unblock one person. Blocking asks first. Nothing is shown for yourself. */
export function BlockButton({ uid, name, big, onDone }: { uid: string; name: string; big?: boolean; onDone?: () => void }) {
  const { profile, setBlock, L, toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (!profile || !uid || uid === profile.uid) return null;
  const on = uid in (profile.blocked ?? {});
  async function tap() {
    if (busy) return;
    if (!on && !confirm(L(
      `${name}-നെ block ചെയ്യണോ? അവരുടെ സാധനങ്ങളും സേവനങ്ങളും റിവ്യൂകളും നിങ്ങൾ കാണില്ല. അവർക്ക് നിങ്ങൾക്ക് ഓർഡറോ ബുക്കിംഗോ സന്ദേശമോ അയയ്ക്കാനും പറ്റില്ല.`,
      `Block ${name}? You won't see their items, services or reviews, and they can't send you orders, bookings or messages.`))) return;
    setBusy(true);
    try {
      await setBlock(uid, on ? null : name);
      toast(on ? L('Unblock ചെയ്തു', 'Unblocked') : L('Block ചെയ്തു. Profile-ൽ നിന്ന് മാറ്റാം.', 'Blocked. You can undo this in Profile.'));
      onDone?.();
    } catch (e) {
      console.error(e);
      toast(L('പറ്റിയില്ല. വീണ്ടും ശ്രമിക്കുക.', "Couldn't do that. Try again."));
    } finally { setBusy(false); }
  }
  const text = on ? L('Unblock ചെയ്യുക', 'Unblock') : L('Block ചെയ്യുക', 'Block');
  return big
    ? <button type="button" className="btn block outline" disabled={busy} onClick={tap}><Ban size={18} aria-hidden /> {on ? text : L('ഈ ആളെ block ചെയ്യുക', 'Block this person')}</button>
    : <button type="button" className="link small" style={{ color: 'var(--muted)', fontWeight: 400 }} disabled={busy} onClick={tap} aria-label={`${text}: ${name}`}><Ban size={13} style={{ verticalAlign: -2 }} aria-hidden /> {text}</button>;
}

/** Profile → Blocked people. */
export function BlockedPeople() {
  const { profile, L } = useApp();
  const list = Object.entries(profile?.blocked ?? {}).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <Screen title={L('Block ചെയ്തവർ', 'Blocked people')}>
      {list.map(([uid, name]) => <div key={uid} className="card"><b className="grow">{name}</b><BlockButton uid={uid} name={name} /></div>)}
      {!list.length && <Empty icon={<Ban size={28} />} text={L('നിങ്ങൾ ആരെയും block ചെയ്തിട്ടില്ല.', "You haven't blocked anyone.")} />}
    </Screen>
  );
}
