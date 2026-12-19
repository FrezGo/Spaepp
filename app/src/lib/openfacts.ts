import type { BarcodeProduct } from './types';

// Direkte Suche bei Open Food Facts & Co. aus der App heraus.
// Normalerweise fragt der Server (GET /api/barcode/:code). Kommt dort nichts zurück,
// weil der Server Open Food Facts nicht erreicht oder noch eine alte Version läuft,
// fragt die App selbst nach. Open Food Facts erlaubt das (CORS offen, Lesen ohne Konto).

const FIELDS = 'code,product_name,product_name_de,generic_name_de,generic_name,brands,quantity,image_front_small_url,image_small_url';
const SOURCES: { id: BarcodeProduct['source']; host: string }[] = [
  { id: 'openfoodfacts', host: 'https://world.openfoodfacts.org' },
  { id: 'openbeautyfacts', host: 'https://world.openbeautyfacts.org' },
  { id: 'openproductsfacts', host: 'https://world.openproductsfacts.org' },
];

type OffProduct = {
  product_name?: string;
  product_name_de?: string;
  generic_name?: string;
  generic_name_de?: string;
  brands?: string;
  quantity?: string;
  image_front_small_url?: string;
  image_small_url?: string;
};

export function listName(name: string, brand: string | null): string | null {
  const n = name.replace(/\s+/g, ' ').trim();
  const b = (brand ?? '').trim();
  if (!n) return b || null;
  if (!b || n.toLowerCase().includes(b.toLowerCase())) return n;
  return `${b} ${n}`;
}

export function fromOpenFacts(data: { status?: unknown; product?: OffProduct } | null, source: BarcodeProduct['source']): BarcodeProduct | null {
  const p = data?.product;
  if (!p || (data.status !== 1 && data.status !== 'success' && data.status !== undefined)) return null;
  const name = p.product_name_de || p.product_name || p.generic_name_de || p.generic_name || '';
  const brand = String(p.brands ?? '').split(',')[0].trim() || null;
  const display = listName(name, brand);
  if (!display) return null;
  return {
    name: display,
    productName: name.trim() || null,
    brand,
    size: String(p.quantity ?? '').trim() || null,
    imageUrl: p.image_front_small_url || p.image_small_url || null,
    source,
  };
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { headers: { accept: 'application/json' }, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Produkt zum Strichcode direkt suchen. null = nirgends bekannt. Wirft, wenn keine Datenbank erreichbar war. */
export async function lookupOpenFactsDirect(code: string, timeoutMs = 8000): Promise<BarcodeProduct | null> {
  let reached = false;
  for (const { id, host } of SOURCES) {
    try {
      const res = await fetchWithTimeout(`${host}/api/v2/product/${code}.json?fields=${FIELDS}`, timeoutMs);
      if (res.status === 404) {
        reached = true;
        continue;
      }
      if (!res.ok) continue;
      reached = true;
      const product = fromOpenFacts(await res.json(), id);
      if (product) return product;
    } catch {
      // nächste Datenbank versuchen
    }
  }
  if (!reached) throw new Error('Produktdatenbank nicht erreichbar');
  return null;
}
