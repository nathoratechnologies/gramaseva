// Makes public/buses/ (stops, and the private buses that call there) from the timings read out of the RTO time sheets.
//   node scripts/build-bus-times.mjs <folder>
// <folder> holds:
//   trips-*.json  made by scripts/read-bus-sheets.mjs: [[rto, [[stop name, arrives, leaves], …]], …] (minutes after midnight)
//   places.json   OpenStreetMap place names of Kerala: [[lat, lng, kind, name, name:en, name:ml, alt_name], …]
// The sheets only give stop names. A name is put on the map where it fits the running times to its neighbours;
// a stop that fits nowhere is left out rather than shown in a wrong place.
import fs from 'node:fs';

const D = process.argv[2];
const OUT = 'public/buses';
const TILE = 0.2; // degrees; keep in step with src/lib/places.ts
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const km = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos((a[0] + b[0]) * Math.PI / 360), a[0] - b[0]) * 111.2;

// ---- Names: without "bus stand", "junction"…, and without spelling differences
const base = (n) => n.toUpperCase().replace(/KL ?-?\d\d\b/g, ' ').replace(/,? ?\b(INDIA|KERALA)\b/g, ' ').replace(/[.,()\-/_']+/g, ' ')
  .replace(/\b(KSRTC|PRIVATE|PVT|MUNICIPAL|MUNICIPALITY|MOFUSSIL|OLD|NEW|BUS|STAND|STATION|STAION|STOP|TERMINAL|TERMINUS|BS|JUNCTION|JUNCT|JN|JCT|JUN|TOWN|CITY|BAZAR|BAZAAR|BUSSTAND|STN)\b/g, ' ')
  .replace(/\s+/g, ' ').trim();
const key = (n) => base(n).toLowerCase().replace(/[^a-z]/g, '').replace(/zh/g, 'l').replace(/([tdkgbjs])h/g, '$1').replace(/ph/g, 'f').replace(/ch/g, 'c')
  .replace(/ck/g, 'k').replace(/ee|ea|ie/g, 'i').replace(/oo|ou/g, 'u').replace(/w/g, 'v').replace(/y/g, 'i').replace(/x/g, 'ks').replace(/(.)\1+/g, '$1')
  .replace(/nj|ng/g, 'n').replace(/d/g, 't').replace(/[aeiou]+$/, '');
const ML = /[ഀ-ൿ]/;

// ---- Places by name
const G = new Map(); // key -> [lat, lng, cost][]
const NAME = new Map(); // "lat,lng" -> [English, Malayalam]
function add(n, lat, lng, cost, ml = '') {
  const k = key(n);
  if (k.length < 3) return;
  const l = G.get(k) ?? G.set(k, []).get(k);
  const same = l.find((c) => km(c, [lat, lng]) < 2.5);
  if (!same) {
    l.push([lat, lng, cost]);
    if (!NAME.has(`${lat},${lng}`)) NAME.set(`${lat},${lng}`, [n, ml]);
    return;
  }
  const old = NAME.get(`${same[0]},${same[1]}`);
  if (cost < same[2]) {
    [same[0], same[1], same[2]] = [lat, lng, cost];
    NAME.set(`${lat},${lng}`, [n, ml || old?.[1] || '']);
  } else if (ml && old && !old[1]) old[1] = ml;
}
for (const [lat, lng, kind, n, en, ml, alt] of read(`${D}/places.json`)) {
  for (const x of new Set([en, n, ...alt.split(';')])) if (/[a-z]/i.test(x)) add(x, lat, lng, /city|town/.test(kind) ? 0.5 : /village|suburb/.test(kind) ? 1 : 1.5, ml || (ML.test(n) ? n : ''));
}
for (const f of fs.readdirSync('public/places')) {
  for (const r of read(`public/places/${f}`)) if (['bus', 'train', 'boat'].includes(r[0])) add(r[3] || '', r[1], r[2], r[0] === 'bus' ? 0.8 : 1.6, r[4] || '');
}
for (const b of read('src/data/kerala/index.json').bodies) if (b[3]) add(b[2], b[3], b[4], 2, b[1]);
add('KOZHIKODE MEDICAL COLLEGE', 11.27236, 75.83681, 0.5, 'മെഡിക്കൽ കോളേജ്, കോഴിക്കോട്');
add('KOTTAYAM MEDICAL COLLEGE', 9.6323, 76.52139, 0.5, 'മെഡിക്കൽ കോളേജ്, കോട്ടയം');
const ALIAS = {
  'KL-11|MEDICAL COLLEGE': 'KOZHIKODE MEDICAL COLLEGE', 'KL-11|MEDICAL COLLEGE HOSPITAL': 'KOZHIKODE MEDICAL COLLEGE', 'KL-11|CITY': 'MANANCHIRA',
  'KL-13|KANNUR HQ HOSP BUS STAND': 'KANNUR', 'KL-05|MCH': 'KOTTAYAM MEDICAL COLLEGE', 'KL-05|MED. COLLEGE': 'KOTTAYAM MEDICAL COLLEGE',
  'KL-11|MUKKOM': 'MUKKAM', 'KL-12|OLD STAND BATHERY': 'SULTAN BATHERY', 'KL-09|VADAKKANCHERRY': 'VADAKKENCHERY', 'KL-07|VYTTILA ANTICLOCKWISE': 'VYTTILA', 'KL-07|VYTTILA CLOCKWISE': 'VYTTILA',
};

// Spelling slips: names one or two letters apart
const byLength = {};
for (const k of G.keys()) (byLength[k.length] ??= []).push(k);
function distance(a, b, max) {
  if (a[0] !== b[0] && a.slice(1, 4) !== b.slice(1, 4)) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...c) > max) return 9;
    p = c;
  }
  return p[b.length];
}
const memo = new Map();
/** Where a stop of this RTO may be: [lat, lng, cost][]. */
function candidates(rto, n) {
  const id = `${rto}|${n}`;
  if (memo.has(id)) return memo.get(id);
  const out = [];
  const push = (k, cost) => { for (const c of G.get(k) ?? []) if (!out.some((o) => km(o, c) < 1.5)) out.push([c[0], c[1], c[2] + cost]); };
  const alias = ALIAS[`${rto.slice(0, 5)}|${n}`];
  if (alias) push(key(alias), 0);
  push(key(n), 0);
  const w = base(n).split(' ');
  if (w.length > 1) {
    const parts = n.split(/ ?[-,] ?/).filter((x) => x.trim());
    if (parts.length > 1) push(key(parts[0]), 0.7);
    push(key(w.slice(0, -1).join(' ')), 1.2);
    push(key(w[0]), 2);
    push(key(w.slice(1).join(' ')), 2.2);
    push(key(w.at(-1)), 2.8);
  }
  const k = key(n);
  if (k.length >= 6) {
    const max = k.length >= 10 ? 2 : 1;
    for (let l = k.length - max; l <= k.length + max; l++) {
      for (const q of byLength[l] ?? []) if (q !== k) { const d = distance(k, q, max); if (d <= max) push(q, 1 + d); }
    }
  }
  memo.set(id, out);
  return out;
}

// ---- Put every stop on the map
const trips = fs.readdirSync(D).filter((f) => /^trips-\d+\.json$/.test(f)).flatMap((f) => read(`${D}/${f}`));
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const sure = new Map();
for (const [r, s] of trips) for (const x of s) { const c = G.get(key(x[0])); if (c?.length === 1) (sure.get(r) ?? sure.set(r, []).get(r)).push(c[0]); }
const centre = new Map([...sure].map(([r, l]) => [r, [median(l.map((x) => x[0])), median(l.map((x) => x[1]))]]));
const patterns = new Map();
for (const [r, s] of trips) {
  const k = `${r}|${s.map((x) => x[0]).join('>')}`;
  (patterns.get(k) ?? patterns.set(k, { r, s, n: 0 }).get(k)).n++;
}
const minutes = (from, to) => ((to - from + 1440) % 1440) || 1;
/** 0 when a distance fits the running time: buses cover about 0.3 km a minute in a straight line. */
const misfit = (d, dt) => { const e = Math.abs(d - dt * 0.3) / (1.2 + dt * 0.12); return e <= 1 ? 0 : Math.min(12, (e - 1) * 2.2); };
const votes = new Map();
for (const { r, s, n } of patterns.values()) {
  const C = centre.get(r);
  const steps = [];
  s.forEach((x, i) => {
    const prev = steps[i - 1];
    steps.push([...candidates(r, x[0]), null].map((c) => {
      const own = c ? c[2] + (C ? Math.max(0, km(c, C) - 50) / 25 : 0) : 4.5; // null = not on the map
      if (!prev) return { c, cost: own, last: c ? [c, x[2]] : null };
      let best = null;
      prev.forEach((p, j) => {
        let t = 0;
        if (c && p.last) {
          const d = km(c, p.last[0]);
          t = misfit(d, minutes(p.last[1], x[1])) + (d < 0.2 && key(x[0]) !== key(s[i - 1][0]) ? 2 : 0);
        }
        const cost = p.cost + t + own;
        if (!best || cost < best.cost) best = { c, cost, j, last: c ? [c, x[2]] : p.last };
      });
      return best;
    }));
  });
  let j = steps.at(-1).reduce((b, p, i, l) => (p.cost < l[b].cost ? i : b), 0);
  for (let i = s.length - 1; i >= 0; i--) {
    const q = steps[i][j], k = `${r}|${s[i][0]}`, id = q.c ? `${q.c[0]},${q.c[1]}` : '';
    const v = votes.get(k) ?? votes.set(k, new Map()).get(k);
    v.set(id, (v.get(id) ?? 0) + n);
    j = q.j ?? 0;
  }
}
const loc = new Map();
for (const [k, v] of votes) {
  const all = [...v.values()].reduce((a, b) => a + b, 0);
  const [id, n] = [...v].sort((a, b) => b[1] - a[1])[0];
  if (id && n / all >= 0.6) loc.set(k, id.split(',').map(Number));
}
// Last check: a stop must fit the running times to its neighbours.
for (let round = 0; round < 3; round++) {
  const e = new Map();
  for (const { r, s, n } of patterns.values()) {
    for (let i = 1; i < s.length; i++) {
      const ka = `${r}|${s[i - 1][0]}`, kb = `${r}|${s[i][0]}`, a = loc.get(ka), b = loc.get(kb);
      if (!a || !b || ka === kb) continue;
      const bad = misfit(km(a, b), minutes(s[i - 1][2], s[i][1])) > 2.2 ? n : 0;
      for (const k of [ka, kb]) { const q = e.get(k) ?? e.set(k, [0, 0]).get(k); q[0] += bad; q[1] += n; }
    }
  }
  for (const [k, [bad, all]] of e) if (bad / all > (round ? 0.5 : 0.65)) loc.delete(k);
}
const checked = new Set();
for (const { r, s } of patterns.values()) { const l = s.map((x) => `${r}|${x[0]}`).filter((k) => loc.has(k)); if (l.length > 1) l.forEach((k) => checked.add(k)); }
for (const k of [...loc.keys()]) if (!checked.has(k)) loc.delete(k);

// ---- Files for the app
const title = (n) => n.replace(/,? ?\b(KERALA|INDIA)\b/gi, '').replace(/[-, ]*\bKL ?-?\d\d\b/g, '').replace(/[ .,-]+$/, '').replace(/\s+/g, ' ').trim()
  .toLowerCase().replace(/(^|[\s.(-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
function nameOf(r, n) {
  const c = loc.get(`${r}|${n}`), q = c && NAME.get(c.join());
  if (!q) return [title(n), ''];
  return [q[0] === q[0].toUpperCase() || q[0] === q[0].toLowerCase() ? title(q[0]) : q[0].replace(/\s+/g, ' ').trim(), q[1]];
}
const stops = new Map();
let calls = 0;
for (const [r, t] of trips) {
  const st = [];
  for (const x of t) {
    const c = loc.get(`${r}|${x[0]}`), id = c ? c.join() : `?${x[0]}`;
    if (st.at(-1)?.id === id) st.at(-1).d = x[2];
    else st.push({ id, c, d: x[2], n: nameOf(r, x[0]) });
  }
  if (st.length < 2) continue;
  const to = st.at(-1).n;
  for (const x of st.slice(0, -1)) { // nobody boards at the last stop
    if (!x.c || to[0] === x.n[0]) continue;
    const e = stops.get(x.id) ?? stops.set(x.id, { c: x.c, n: x.n, to: new Map() }).get(x.id);
    const v = e.to.get(to[0]) ?? e.to.set(to[0], { n: to, t: new Set() }).get(to[0]);
    if (!v.t.has(x.d)) { v.t.add(x.d); calls++; }
  }
}
const tiles = {};
for (const e of stops.values()) (tiles[`${Math.floor(e.c[0] / TILE)}_${Math.floor(e.c[1] / TILE)}`] ??= []).push(e);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const [f, l] of Object.entries(tiles)) {
  const names = [], at = new Map();
  const ix = (n) => { const k = n.join('|'); if (!at.has(k)) { at.set(k, names.length); names.push(n[1] ? n : [n[0]]); } return at.get(k); };
  // stop = [lat, lng, name, [[towards, minute, minute, …], …]]
  const rows = l.map((e) => [+e.c[0].toFixed(4), +e.c[1].toFixed(4), ix(e.n), [...e.to.values()].map((v) => [ix(v.n), ...[...v.t].sort((a, b) => a - b)])]);
  const j = JSON.stringify({ names, stops: rows });
  bytes += j.length;
  fs.writeFileSync(`${OUT}/${f}.json`, j);
}
console.log(`${trips.length} trips, ${stops.size} stops, ${calls} times, ${Object.keys(tiles).length} files, ${Math.round(bytes / 1024)} KB`);
