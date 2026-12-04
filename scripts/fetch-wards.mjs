// Every panchayat, municipality and corporation of Kerala with its wards and elected members (2025 election).
//  - wards and members: State Election Commission, Kerala (sec.kerala.gov.in → Elected Members)
//  - locations and English names: Wikidata (CC0), joined by the Election Commission's own code
// Run again after an election or by-elections: node scripts/fetch-wards.mjs [cache-folder]
// Downloads about 1,100 small pages, one at a time (10–15 minutes). Writes src/data/kerala/*.json
import fs from 'node:fs';

const BASE = 'https://sec.kerala.gov.in';
const CACHE = process.argv[2] ?? '.wards-cache';
const OUT = 'src/data/kerala';
const UA = { 'User-Agent': 'kerala-wards-download/1.0' };
const DISTRICTS = [
  ['തിരുവനന്തപുരം', 'Thiruvananthapuram'], ['കൊല്ലം', 'Kollam'], ['പത്തനംതിട്ട', 'Pathanamthitta'], ['ആലപ്പുഴ', 'Alappuzha'], ['കോട്ടയം', 'Kottayam'],
  ['ഇടുക്കി', 'Idukki'], ['എറണാകുളം', 'Ernakulam'], ['തൃശൂർ', 'Thrissur'], ['പാലക്കാട്', 'Palakkad'], ['മലപ്പുറം', 'Malappuram'],
  ['കോഴിക്കോട്', 'Kozhikode'], ['വയനാട്', 'Wayanad'], ['കണ്ണൂർ', 'Kannur'], ['കാസർഗോഡ്', 'Kasaragod'],
];
const CORPORATIONS = { 1: ['C01001', 'തിരുവനന്തപുരം'], 2: ['C02002', 'കൊല്ലം'], 7: ['C07003', 'കൊച്ചി'], 8: ['C08004', 'തൃശൂർ'], 11: ['C11005', 'കോഴിക്കോട്'], 13: ['C13006', 'കണ്ണൂർ'] };

fs.mkdirSync(CACHE, { recursive: true });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function page(u) {
  // Page ids differ only by capital letters, which Windows file names ignore: mark the capitals.
  const f = `${CACHE}/${u.replace(/\W/g, '_').replace(/[A-Z]/g, '$&+')}.html`;
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  for (let i = 1; i <= 6; i++) {
    try {
      const r = await fetch(BASE + u, { headers: UA, signal: AbortSignal.timeout(60000) });
      const s = await r.text();
      if (r.ok && s.includes('<table')) { fs.writeFileSync(f, s); await pause(350); return s; }
    } catch { /* try again */ }
    await pause(5000 * i);
  }
  throw new Error('Could not read ' + u);
}

const CHILLU = { 'ന': 'ൻ', 'ണ': 'ൺ', 'ര': 'ർ', 'ല': 'ൽ', 'ള': 'ൾ' };
/** Plain text, with old-style chillu letters written the modern way. */
const clean = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"')
  .replace(/([നണരലള])\u0d4d\u200d/g, (_, c) => CHILLU[c]).replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const fold = (s) => s.replace(/[\u0d4d\s.\-_,()]/g, '').replace(/[ൻൺർൽൾ]/g, (c) => ({ 'ൻ': 'ന', 'ൺ': 'ണ', 'ർ': 'ര', 'ൽ': 'ല', 'ൾ': 'ള' })[c]);

// Ward names not found in Wikidata are spelled out in English letters.
const CON = { 'ക': 'k', 'ഖ': 'kh', 'ഗ': 'g', 'ഘ': 'gh', 'ങ': 'ng', 'ച': 'ch', 'ഛ': 'ch', 'ജ': 'j', 'ഝ': 'jh', 'ഞ': 'nj', 'ട': 'd', 'ഠ': 'd', 'ഡ': 'd', 'ഢ': 'd', 'ണ': 'n', 'ത': 'th', 'ഥ': 'th', 'ദ': 'd', 'ധ': 'dh', 'ന': 'n', 'പ': 'p', 'ഫ': 'f', 'ബ': 'b', 'ഭ': 'bh', 'മ': 'm', 'യ': 'y', 'ര': 'r', 'റ': 'r', 'ല': 'l', 'ള': 'l', 'ഴ': 'zh', 'വ': 'v', 'ശ': 's', 'ഷ': 'sh', 'സ': 's', 'ഹ': 'h' };
const VOW = { 'അ': 'a', 'ആ': 'a', 'ഇ': 'i', 'ഈ': 'ee', 'ഉ': 'u', 'ഊ': 'oo', 'ഋ': 'ri', 'എ': 'e', 'ഏ': 'e', 'ഐ': 'ai', 'ഒ': 'o', 'ഓ': 'o', 'ഔ': 'au' };
const SIGN = { 'ാ': 'a', 'ി': 'i', 'ീ': 'ee', 'ു': 'u', 'ൂ': 'oo', 'ൃ': 'ri', 'െ': 'e', 'േ': 'e', 'ൈ': 'ai', 'ൊ': 'o', 'ോ': 'o', 'ൌ': 'au', 'ൗ': 'au' };
const END = { 'ൻ': 'n', 'ൺ': 'n', 'ർ': 'r', 'ൽ': 'l', 'ൾ': 'l', 'ൿ': 'k', 'ം': 'm', 'ഃ': '' };
const PAIR = [['ന്റ', 'ന്~'], ['റ്റ', '^'], ['ട്ട', '^'], ['ങ്ങ', 'ങ'], ['ഞ്ഞ', 'ഞ'], ['ച്ച', 'ച'], ['ത്ത', 'ത'], ['ങ്ക', 'ന്ക'], ['ഞ്ച', 'ന്ച'], ['ള്ള', 'ല്ല'], ['ക്ഷ', 'ക്ഷ']];
const WORD = { 'വടക്ക്': 'North', 'തെക്ക്': 'South', 'കിഴക്ക്': 'East', 'പടിഞ്ഞാറ്': 'West', 'നോർത്ത്': 'North', 'സൗത്ത്': 'South', 'ഈസ്റ്റ്': 'East', 'വെസ്റ്റ്': 'West', 'ടൗൺ': 'Town', 'സെൻട്രൽ': 'Central', 'മാർക്കറ്റ്': 'Market', 'സ്കൂൾ': 'School', 'ഹൈസ്കൂൾ': 'High School', 'ആശുപത്രി': 'Hospital', 'റെയിൽവേ': 'Railway', 'സ്റ്റേഷൻ': 'Station', 'പഞ്ചായത്ത്': 'Panchayat', 'ഓഫീസ്': 'Office', 'ജംഗ്ഷൻ': 'Junction', 'ബസാർ': 'Bazar' };
function english(ml) {
  return ml.split(/(\s+|-)/).map((w) => {
    if (!/[\u0d00-\u0d7f]/.test(w)) return w;
    if (WORD[w]) return WORD[w];
    w = w.replace(/ളള/g, 'ള്ള');
    for (const [a, b] of PAIR) w = w.split(a).join(b);
    const c = [...w]; let o = '';
    for (let i = 0; i < c.length; i++) {
      const con = c[i] === '^' ? 'tt' : c[i] === '~' ? 't' : CON[c[i]];
      if (con) {
        o += con;
        if (c[i + 1] === '്') { i++; if (i === c.length - 1) o += 'u'; } else if (!SIGN[c[i + 1]]) o += 'a';
      } else o += VOW[c[i]] ?? SIGN[c[i]] ?? END[c[i]] ?? c[i];
    }
    return o.charAt(0).toUpperCase() + o.slice(1);
  }).join('');
}

const ROLE = (s) => (/വൈസ് പ്രസിഡന്റ്/.test(s) ? 'Vice President' : /പ്രസിഡന്റ്/.test(s) ? 'President' : /ഡെപ്യൂട്ടി മേയർ/.test(s) ? 'Deputy Mayor' : /മേയർ/.test(s) ? 'Mayor'
  : /ഡെപ്യൂട്ടി ചെയർ/.test(s) ? 'Deputy Chairperson' : /കമ്മിറ്റി ?ചെയർ/.test(s) ? 'Standing Committee Chairman' : /^ചെയർ/.test(s) ? 'Chairperson' : 'Member');
const rowsOf = (s) => s.slice(s.indexOf('<tbody'), s.indexOf('</tbody')).split(/<tr[ >]/).slice(1).map((r) => r.split('<td').slice(1).map((x) => clean('<td' + x)));

// ---- Election Commission
const bodies = [];
for (const type of ['G', 'M', 'C']) {
  const top = await page('/public/wyrdst/' + type);
  for (const [, link, dname] of top.matchAll(/href="(\/public\/wyrlb\/[^"]+)"[^>]*>([^<]+)/g)) {
    const list = await page(link);
    if (type === 'C') {
      const d = DISTRICTS.findIndex(([ml]) => fold(ml) === fold(clean(dname))) + 1 || (/തൃശ/.test(dname) ? 8 : 0);
      const [code, name] = CORPORATIONS[d];
      bodies.push({ code, name, rows: rowsOf(list) });
      continue;
    }
    const totals = Object.fromEntries(rowsOf(list).map((r) => [/[GM]\d{5}/.exec(r.join(' '))?.[0], +r[2]]));
    for (const [, l, text] of list.matchAll(/href="(\/public\/wyrw\/[^"]+)"[^>]*>([^<]+)/g)) {
      const [code, ...n] = clean(text).split(' - ');
      const rows = rowsOf(await page(l));
      if (totals[code] !== rows.length) throw new Error(`${code}: ${rows.length} wards read, the Commission says ${totals[code]}`);
      bodies.push({ code, name: n.join(' - '), rows });
    }
  }
  console.log(type, bodies.length);
}

// ---- Wikidata: places by Election Commission code
const sparql = `SELECT ?sec ?co ?cg ?en ?ml WHERE { ?x wdt:P11817 ?sec. OPTIONAL{?x wdt:P625 ?co} OPTIONAL{?x wdt:P5140 ?cg}
  OPTIONAL{?x rdfs:label ?en. FILTER(LANG(?en)='en')} OPTIONAL{?x rdfs:label ?ml. FILTER(LANG(?ml)='ml')} }`;
const wr = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql), { headers: { ...UA, Accept: 'application/sparql-results+json' } });
const wiki = {};
for (const b of (await wr.json()).results.bindings) wiki[b.sec.value] ??= { en: b.en?.value ?? '', ml: clean(b.ml?.value ?? ''), at: (b.cg ?? b.co)?.value };
const oldWards = {}; // local body → ward name → English name
for (const [k, w] of Object.entries(wiki)) if (k.length > 6 && w.ml && w.en) (oldWards[k.slice(0, 6)] ??= {})[fold(w.ml)] = w.en.replace(/\s*\(.*\)$/, '');

const index = [], wards = {};
let total = 0, known = 0;
for (const b of bodies) {
  const w = wiki[b.code], d = +b.code.slice(1, 3);
  const m = /Point\(([\d.]+) ([\d.]+)\)/.exec(w?.at ?? '');
  if (!m) { console.log('no location:', b.code, b.name); continue; }
  let list = b.rows.filter((r) => r.length >= 3 && +r[0] > 0).map((r) => ({ no: +r[0], name: r[1], member: r[2], role: ROLE(r[3] ?? '') })).sort((x, y) => x.no - y.no);
  if (list.some((x, i) => x.no !== i + 1)) { console.log('incomplete ward list left out:', b.code, b.name); list = []; }
  const en = w.en.replace(/\s*(grama?\s*panchaya\w*|municipality|municipal corporation|corporation)\s*$/i, '').trim();
  const alt = w.ml.replace(/\s*(ഗ്രാമ\s*പഞ്ചായത്ത്|നഗരസഭ|മുനിസിപ്പാലിറ്റി|മുനിസിപ്പൽ കോർപ്പറേഷൻ|കോർപ്പറേഷൻ)\s*$/, '').trim();
  index.push([b.code, b.name, en, +(+m[2]).toFixed(5), +(+m[1]).toFixed(5), list.length, ...(alt && fold(alt) !== fold(b.name) ? [alt] : [])]);
  (wards[d] ??= {})[b.code] = list.map((x) => {
    const e = oldWards[b.code]?.[fold(x.name)]; if (e) known++; total++;
    return [x.name, e ?? english(x.name), x.member, ...(x.role === 'Member' ? [] : [x.role])];
  });
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify({ districts: DISTRICTS, bodies: index }));
for (const [d, w] of Object.entries(wards)) fs.writeFileSync(`${OUT}/wards-${d}.json`, JSON.stringify(w));
console.log('local bodies', index.length, 'wards', total, 'with a known English name', known);
