// Pure price comparison: which single store is cheapest for the whole list?
//
// For every store near the list and every open item, the best matching price is, in order:
//   1. a price observed in exactly this store (OpenStreetMap id matches)
//   2. a chain-wide price of the store's chain (e.g. Aldi Süd, same price in every branch)
//   3. a price seen in another branch of the same chain nearby (marked as estimate)
// Stores are ranked by how many items have a price, then by total.

function pickPrice(prices, store) {
  let best = null;
  let bestRank = Infinity;
  for (const p of prices) {
    if (p.chain !== store.chain && p.store?.osmId !== store.osmId) continue;
    const rank = p.store?.osmId && p.store.osmId === store.osmId ? 0 : p.chainWide ? 1 : 2;
    if (rank < bestRank || (rank === bestRank && p.priceCents < best.priceCents)) {
      best = p;
      bestRank = rank;
    }
  }
  if (!best) return null;
  return {
    priceCents: best.priceCents,
    regularPriceCents: best.regularPriceCents ?? null,
    isOffer: !!best.isOffer,
    validTo: best.validTo ?? null,
    productName: best.product?.name ?? null,
    brand: best.product?.brand ?? null,
    quantity: best.product?.quantity ?? null,
    source: best.source,
    observedAt: best.observedAt,
    match: bestRank === 0 ? 'store' : bestRank === 1 ? 'chain' : 'branch',
  };
}

/**
 * @param {Array<{id,name,chain,chainName,osmId,distanceKm,address}>} stores
 * @param {Array<{id,name,quantity}>} items  open (unchecked) list items
 * @param {Record<string,{prices:Array}>} results  importer lookup results keyed by item name
 */
export function compareStores(stores, items, results) {
  const ranked = [];
  let withoutPrices = 0;
  for (const store of stores) {
    if (!store.chain) {
      withoutPrices++;
      continue;
    }
    let totalCents = 0;
    const priced = [];
    const missing = [];
    for (const item of items) {
      const price = pickPrice(results[item.name]?.prices ?? [], store);
      if (price) {
        totalCents += price.priceCents;
        priced.push({ itemId: item.id, name: item.name, quantity: item.quantity, price });
      } else {
        missing.push({ itemId: item.id, name: item.name });
      }
    }
    if (!priced.length) {
      withoutPrices++;
      continue;
    }
    ranked.push({
      store: {
        id: store.id,
        osmId: store.osmId ?? null,
        name: store.name,
        chain: store.chain,
        chainName: store.chainName ?? null,
        address: store.address ?? null,
        distanceKm: store.distanceKm ?? null,
      },
      totalCents,
      pricedCount: priced.length,
      missingCount: missing.length,
      priced,
      missing,
    });
  }
  ranked.sort(
    (a, b) => b.pricedCount - a.pricedCount || a.totalCents - b.totalCents || (a.store.distanceKm ?? 0) - (b.store.distanceKm ?? 0),
  );
  return { stores: ranked, storesWithoutPrices: withoutPrices, itemCount: items.length };
}
