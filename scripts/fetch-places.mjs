// Downloads schools, hospitals, offices, stations, bus stops and boat jetties of all Kerala from OpenStreetMap (free)
// into public/places/. Run again every few months to refresh: node scripts/fetch-places.mjs
import fs from 'node:fs';

const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const OUT = 'public/places';
const TILE = 0.2; // degrees; keep in step with src/lib/places.ts
const KINDS = {
  hospital: ['nwr[amenity~"^(hospital|clinic|doctors)$"]', 'nwr[healthcare~"^(hospital|clinic|centre|doctor|alternative)$"]'],
  school: ['nwr[amenity~"^(school|college|university)$"]'],
  office: ['nwr[amenity~"^(townhall|police|post_office|courthouse|fire_station)$"]', 'nwr[office=government]'],
  bus: ['nwr[amenity=bus_station]', 'node[highway=bus_stop]'],
  boat: ['nwr[amenity=ferry_terminal]'],
  train: ['nwr[railway~"^(station|halt)$"][!subway][station!=subway]'],
};

async function ask(filters) {
  const q = `[out:json][timeout:170];area["ISO3166-2"="IN-KL"]->.k;(${filters.map((f) => `${f}[name](area.k);`).join('')});out center tags;`;
  for (let i = 0; i < 24; i++) {
    const server = SERVERS[i % SERVERS.length];
    try {
      const r = await fetch(server, {
        method: 'POST', body: 'data=' + encodeURIComponent(q), signal: AbortSignal.timeout(180000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'kerala-places-download/1.0' },
      });
      const j = JSON.parse(await r.text());
      if (!j.remark && j.elements.length) return j.elements;
    } catch { /* busy: wait and try again */ }
    console.log('  server busy, trying again…');
    await new Promise((r) => setTimeout(r, 15000));
  }
  throw new Error('The map servers are busy. Try again later.');
}

const ML = /[\u0D00-\u0D7F]/;
const tiles = {};
const trains = [];
for (const [kind, filters] of Object.entries(KINDS)) {
  const seen = new Set();
  for (const e of await ask(filters)) {
    const t = e.tags, lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (lat == null || Object.keys(t).some((k) => /^(disused|abandoned|demolished|construction|proposed)/.test(k))) continue;
    const ml = t['name:ml'] || (ML.test(t.name) ? t.name : '');
    const en = t['name:en'] || (ML.test(t.name) ? '' : t.name);
    if (/^(school ?grounds?|ground|play ?ground|bus ?stop|unknown|school|hospital|office|police)$/i.test((en || ml).trim())) continue; // says nothing
    if (kind === 'school' && /grounds?/i.test(en)) continue;
    // The same place is often drawn twice (a point and a building).
    const key = `${(en || ml).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')}|${lat.toFixed(2)}|${lng.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const phone = (t.phone || t['contact:phone'] || t['contact:mobile'] || '').split(/[;,/]/)[0].trim();
    const row = [kind, +lat.toFixed(5), +lng.toFixed(5), en.trim(), ml.trim(), phone, kind === 'train' ? t.ref ?? t['railway:ref'] ?? '' : ''];
    while (row.at(-1) === '') row.pop();
    if (kind === 'train') trains.push(row);
    else (tiles[`${Math.floor(lat / TILE)}_${Math.floor(lng / TILE)}`] ??= []).push(row);
  }
  console.log(kind, seen.size);
}
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const [k, rows] of Object.entries(tiles)) fs.writeFileSync(`${OUT}/${k}.json`, JSON.stringify(rows));
fs.writeFileSync(`${OUT}/train.json`, JSON.stringify(trains));
console.log('files', Object.keys(tiles).length + 1);
