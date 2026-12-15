// Small helpers to normalise product names, quantities and distances.

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

export function normName(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => UMLAUTS[c])
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function tokens(s) {
  return normName(s).split(' ').filter((t) => t.length > 1);
}

// "500 g", "1,5 l", "6 x 1,5 l", "250ml" -> { value, unit } with unit g | ml | stk
export function parseQuantity(text) {
  if (!text) return { value: null, unit: null };
  const s = String(text).toLowerCase().replace(',', '.');
  const multi = s.match(/(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|l|ml|cl)\b/);
  const single = s.match(/(\d+(?:\.\d+)?)\s*(kg|g|l|ml|cl|stk|stück|st)\b/);
  let count = 1;
  let value;
  let unit;
  if (multi) {
    count = Number(multi[1]);
    value = Number(multi[2]);
    unit = multi[3];
  } else if (single) {
    value = Number(single[1]);
    unit = single[2];
  } else {
    return { value: null, unit: null };
  }
  const factor = { kg: [1000, 'g'], g: [1, 'g'], l: [1000, 'ml'], ml: [1, 'ml'], cl: [10, 'ml'] }[unit];
  if (factor) return { value: round(count * value * factor[0]), unit: factor[1] };
  return { value: count * value, unit: 'stk' };
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

export function euroToCents(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Map OSM brand / free text to our chain ids (same slugs as server/src/stores/chains.js).
// Netto Nord (netto-nord) can't be told apart from text alone; it maps to netto here.
const CHAINS = [
  ['aldi-sued', /aldi\s*s(ue|ü)d/],
  ['aldi-nord', /aldi\s*nord/],
  ['aldi', /\baldi\b/],
  ['lidl', /\blidl\b/],
  ['rewe', /\brewe\b/],
  ['penny', /\bpenny\b/],
  ['netto', /\bnetto\b/],
  ['edeka', /\bedeka\b/],
  ['kaufland', /\bkaufland\b/],
  ['norma', /\bnorma\b/],
  ['globus', /\bglobus\b/],
  ['real', /\breal\b/],
  ['tegut', /\btegut\b/],
  ['famila', /\bfamila\b/],
  ['hit', /^hit\b/],
  ['combi', /\bcombi\b/],
  ['v-markt', /\bv[\s-]?markt\b/],
  ['denns', /\bdenn'?s\b/],
  ['alnatura', /\balnatura\b/],
  ['bio-company', /\bbio\s*company\b/],
  ['nahkauf', /\bnahkauf\b/],
  ['diska', /\bdiska\b/],
  ['dm', /^dm\b/],
  ['rossmann', /\brossmann\b/],
];

export function chainFromText(text) {
  const s = String(text ?? '').toLowerCase();
  for (const [id, re] of CHAINS) if (re.test(s)) return id;
  return normName(s).replace(/ /g, '-') || 'unbekannt';
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}
