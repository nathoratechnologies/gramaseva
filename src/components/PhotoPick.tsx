import { useState } from 'react';
import { Camera } from 'lucide-react';
import { useApp } from '../lib/app';
import { compressImage } from '../lib/util';
import { Avatar } from './ui';

/** A person's own photo (workers, drivers and delivery people). Kept small, because lists load it for every person. */
export function PhotoPick({ name, value, onChange, required }: { name: string; value: string; onChange: (photo: string) => void | Promise<void>; required?: boolean }) {
  const { L, toast } = useApp();
  const [busy, setBusy] = useState(false);
  async function pick(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try {
      let photo = '';
      try { photo = await compressImage(f, 360, 0.7); } catch { toast(L('ഈ ഫോട്ടോ എടുക്കാൻ പറ്റിയില്ല. വേറൊന്ന് നോക്കുക.', "Couldn't read this photo. Try another one.")); }
      if (photo) await onChange(photo);
    } finally { setBusy(false); }
  }
  return (
    <div className="card">
      <Avatar name={name || '?'} photo={value} size="lg" />
      <span className="stack grow" style={{ gap: 6 }}>
        <b>{L('നിങ്ങളുടെ ഫോട്ടോ', 'Your photo')}{required && L(' (നിർബന്ധം)', ' (required)')}</b>
        <span className="muted small">{L('മുഖം വ്യക്തമായി കാണണം. ഈ ഫോട്ടോ ആളുകൾക്ക് കാണാം.', 'Your face must be clear. People can see this photo.')}</span>
        <label className="btn sm outline" style={{ cursor: 'pointer' }}>
          <Camera size={18} aria-hidden /> {busy ? L('കാത്തിരിക്കുക…', 'Please wait…') : value ? L('ഫോട്ടോ മാറ്റുക', 'Change photo') : L('ഫോട്ടോ ചേർക്കുക', 'Add photo')}
          <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </span>
    </div>
  );
}
