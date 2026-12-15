// Erkennt die Supermarktkette aus den OpenStreetMap-Tags (brand, name, operator).
// Die "key"-Werte sind stabile IDs, die später der Preisvergleich nutzt.

const CHAINS = [
  // Reihenfolge ist wichtig: spezifischere Muster zuerst.
  { key: 'aldi_sued', name: 'Aldi Süd', patterns: [/aldi\s*s(ü|ue|u)d/] },
  { key: 'aldi_nord', name: 'Aldi Nord', patterns: [/aldi\s*nord/] },
  { key: 'aldi', name: 'Aldi', patterns: [/\baldi\b/] },
  { key: 'lidl', name: 'Lidl', patterns: [/\blidl\b/] },
  { key: 'rewe', name: 'Rewe', patterns: [/\brewe\b/] },
  { key: 'penny', name: 'Penny', patterns: [/\bpenny\b/] },
  { key: 'netto_nord', name: 'Netto (Nord)', patterns: [/netto.*(stavenhagen|dansk|scottie|hund)/] },
  { key: 'netto_marken_discount', name: 'Netto Marken-Discount', patterns: [/\bnetto\b/] },
  { key: 'kaufland', name: 'Kaufland', patterns: [/\bkaufland\b/] },
  { key: 'edeka', name: 'Edeka', patterns: [/\bedeka\b/, /\be\s*center\b/, /\be-center\b/, /\bmarktkauf\b/, /\bnp[\s-]*markt\b/] },
  { key: 'norma', name: 'Norma', patterns: [/\bnorma\b/] },
  { key: 'globus', name: 'Globus', patterns: [/\bglobus\b/] },
  { key: 'tegut', name: 'tegut', patterns: [/\btegut\b/] },
  { key: 'famila', name: 'famila', patterns: [/\bfamila\b/] },
  { key: 'hit', name: 'HIT', patterns: [/^hit\b/, /\bhit\s*markt\b/] },
  { key: 'combi', name: 'Combi', patterns: [/\bcombi\b/] },
  { key: 'v_markt', name: 'V-Markt', patterns: [/\bv[\s-]*markt\b/] },
  { key: 'denns', name: 'denn\'s Biomarkt', patterns: [/\bdenn'?s\b/] },
  { key: 'alnatura', name: 'Alnatura', patterns: [/\balnatura\b/] },
  { key: 'bio_company', name: 'Bio Company', patterns: [/\bbio\s*company\b/] },
  { key: 'nahkauf', name: 'Nahkauf', patterns: [/\bnahkauf\b/] },
  { key: 'diska', name: 'diska', patterns: [/\bdiska\b/] },
];

function norm(text) {
  return String(text ?? '').toLowerCase().trim();
}

/**
 * @param {Record<string,string>} tags OSM-Tags eines Markts
 * @returns {{ key: string, name: string } | null} Kette oder null (unabhängiger Markt / unbekannt)
 */
export function detectChain(tags = {}) {
  // brand ist am verlässlichsten, danach Name, dann Betreiber.
  const candidates = [tags.brand, tags['brand:de'], tags.name, tags.operator].map(norm).filter(Boolean);
  for (const text of candidates) {
    for (const chain of CHAINS) {
      if (chain.patterns.some((p) => p.test(text))) return { key: chain.key, name: chain.name };
    }
  }
  return null;
}

export const KNOWN_CHAINS = CHAINS.map(({ key, name }) => ({ key, name }));
