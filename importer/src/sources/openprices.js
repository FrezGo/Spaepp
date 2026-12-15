// Open Prices (Open Food Facts): crowd-sourced prices, licensed ODbL.
// Docs: https://prices.openfoodfacts.org/api/docs
import { chainFromText, euroToCents, parseQuantity } from '../normalize.js';

export const SOURCE = 'openprices';
const BASE = process.env.OPENPRICES_URL || 'https://prices.openfoodfacts.org';

// Imports all prices of the last `days` days within `radiusKm` around each area.
export async function importOpenPrices({ store, areas, days = 365, radiusKm = 15, fetchImpl = fetch, maxPages = 20, log = () => {} }) {
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  let imported = 0;
  let skipped = 0;
  for (const area of areas) {
    for (let page = 1; page <= maxPages; page++) {
      const url = new URL('/api/v1/prices', BASE);
      url.search = new URLSearchParams({
        lat: String(area.lat),
        lon: String(area.lng),
        radius_km: String(radiusKm),
        currency: 'EUR',
        date__gte: since,
        order_by: '-date',
        size: '100',
        page: String(page),
      }).toString();
      const res = await fetchImpl(url, { headers: { 'User-Agent': 'Spaepp/0.1 (private shopping list app)' } });
      if (!res.ok) throw new Error(`Open Prices antwortet mit HTTP ${res.status}`);
      const body = await res.json();
      const items = body.items ?? body.results ?? [];
      store.transaction(() => {
        for (const item of items) {
          if (saveItem(store, item)) imported++;
          else skipped++;
        }
      });
      const pages = body.pages ?? Math.ceil((body.total ?? 0) / (body.size ?? 100));
      if (!items.length || page >= pages) break;
    }
    log(`openprices: Gebiet ${area.lat},${area.lng} fertig`);
  }
  return { imported, message: skipped ? `${skipped} Einträge ohne Barcode oder Laden übersprungen` : null };
}

function saveItem(store, item) {
  const loc = item.location ?? {};
  const code = item.product_code ?? item.product?.code;
  const priceCents = euroToCents(item.price);
  if (!code || priceCents == null || !loc.osm_id) return false;

  const prod = item.product ?? {};
  const qty =
    prod.product_quantity != null
      ? normaliseOffQuantity(prod.product_quantity, prod.product_quantity_unit)
      : parseQuantity(prod.quantity);
  const productId = store.upsertProduct({
    ean: String(code),
    name: prod.product_name || item.product_name || `Produkt ${code}`,
    brand: prod.brands || null,
    quantityValue: qty.value,
    quantityUnit: qty.unit,
  });

  const chain = chainFromText(loc.osm_brand || loc.osm_name);
  const osmId = `${String(loc.osm_type ?? item.location_osm_type ?? 'node').toLowerCase()}/${loc.osm_id}`;
  const storeId = store.upsertStore({
    chain,
    externalId: `osm:${osmId}`,
    osmId,
    name: loc.osm_name || null,
    postcode: loc.osm_address_postcode || null,
    city: loc.osm_address_city || null,
    lat: loc.osm_lat != null ? Number(loc.osm_lat) : null,
    lon: loc.osm_lon != null ? Number(loc.osm_lon) : null,
  });

  store.addPrice({
    productId,
    storeId,
    chain,
    priceCents,
    regularPriceCents: item.price_is_discounted ? euroToCents(item.price_without_discount) : null,
    isOffer: !!item.price_is_discounted,
    source: SOURCE,
    sourceRef: String(item.id),
    observedAt: item.date ? `${item.date}T12:00:00.000Z` : item.created,
  });
  return true;
}

function normaliseOffQuantity(value, unit) {
  const u = String(unit ?? 'g').toLowerCase();
  return parseQuantity(`${value} ${u}`);
}
