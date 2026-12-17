import { normName, tokens, distanceKm, today } from './normalize.js';

// Data access for the prices database.
export function createStore(db) {
  const q = {
    productByEan: db.prepare('SELECT * FROM products WHERE ean = ?'),
    productByKey: db.prepare('SELECT * FROM products WHERE source_key = ?'),
    insertProduct: db.prepare(
      `INSERT INTO products (ean, source_key, name, name_norm, brand, quantity_value, quantity_unit)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    ),
    updateProduct: db.prepare(
      `UPDATE products SET name = ?, name_norm = ?, brand = COALESCE(?, brand),
         quantity_value = COALESCE(?, quantity_value), quantity_unit = COALESCE(?, quantity_unit),
         ean = COALESCE(ean, ?)
       WHERE id = ?`,
    ),
    storeByExt: db.prepare('SELECT * FROM stores WHERE chain = ? AND external_id = ?'),
    insertStore: db.prepare(
      `INSERT INTO stores (chain, external_id, osm_id, name, street, postcode, city, lat, lon)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    ),
    updateStore: db.prepare(
      `UPDATE stores SET osm_id = COALESCE(?, osm_id), name = COALESCE(?, name), street = COALESCE(?, street),
         postcode = COALESCE(?, postcode), city = COALESCE(?, city), lat = COALESCE(?, lat), lon = COALESCE(?, lon)
       WHERE id = ?`,
    ),
    upsertPrice: db.prepare(
      `INSERT INTO prices (product_id, store_id, chain, price_cents, regular_price_cents, unit_price_cents, unit,
         is_offer, valid_to, source, source_ref, user_id, observed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (source, source_ref) DO UPDATE SET
         price_cents = excluded.price_cents, regular_price_cents = excluded.regular_price_cents,
         unit_price_cents = excluded.unit_price_cents, unit = excluded.unit, is_offer = excluded.is_offer,
         valid_to = excluded.valid_to, observed_at = excluded.observed_at
       RETURNING id`,
    ),
    startRun: db.prepare("INSERT INTO import_runs (source, started_at) VALUES (?, datetime('now')) RETURNING id"),
    finishRun: db.prepare("UPDATE import_runs SET finished_at = datetime('now'), ok = ?, imported = ?, message = ? WHERE id = ?"),
  };

  function upsertProduct({ ean = null, sourceKey = null, name, brand = null, quantityValue = null, quantityUnit = null }) {
    if (!name) throw new Error('product name missing');
    const existing = (ean && q.productByEan.get(ean)) || (sourceKey && q.productByKey.get(sourceKey));
    if (existing) {
      q.updateProduct.run(name, normName(name), brand, quantityValue, quantityUnit, ean, existing.id);
      return existing.id;
    }
    return q.insertProduct.get(ean, sourceKey, name, normName(name), brand, quantityValue, quantityUnit).id;
  }

  function upsertStore({ chain, externalId, osmId = null, name = null, street = null, postcode = null, city = null, lat = null, lon = null }) {
    const existing = q.storeByExt.get(chain, String(externalId));
    if (existing) {
      q.updateStore.run(osmId, name, street, postcode, city, lat, lon, existing.id);
      return existing.id;
    }
    return q.insertStore.get(chain, String(externalId), osmId, name, street, postcode, city, lat, lon).id;
  }

  function addPrice(p) {
    return q.upsertPrice.get(
      p.productId,
      p.storeId ?? null,
      p.chain,
      p.priceCents,
      p.regularPriceCents ?? null,
      p.unitPriceCents ?? null,
      p.unit ?? null,
      p.isOffer ? 1 : 0,
      p.validTo ?? null,
      p.source,
      p.sourceRef ?? null,
      p.userId ?? null,
      p.observedAt ?? new Date().toISOString(),
    ).id;
  }

  function transaction(fn) {
    db.exec('BEGIN');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  async function run(source, fn) {
    const runId = q.startRun.get(source).id;
    try {
      const { imported = 0, message = null } = (await fn()) ?? {};
      q.finishRun.run(1, imported, message, runId);
      return { ok: true, imported, message };
    } catch (e) {
      q.finishRun.run(0, 0, String(e?.message ?? e).slice(0, 500), runId);
      return { ok: false, imported: 0, message: String(e?.message ?? e) };
    }
  }

  // Latest valid price per (product, store-or-chain), filtered by ean / search text / chain / area.
  function findPrices({ ean, text, chain, near, radiusKm = 10, limit = 200, maxAgeDays = 120 }) {
    const where = ['(p.valid_to IS NULL OR p.valid_to >= ?)', "p.observed_at >= datetime('now', ?)"];
    const args = [today(), `-${Number(maxAgeDays) || 120} days`];
    if (ean) {
      where.push('pr.ean = ?');
      args.push(ean);
    }
    if (text) {
      const toks = tokens(text);
      if (!toks.length) return [];
      for (const t of toks) {
        where.push("(' ' || pr.name_norm || ' ') LIKE ?");
        args.push(`%${t}%`);
      }
    }
    if (chain) {
      where.push('p.chain = ?');
      args.push(chain);
    }
    const rows = db
      .prepare(
        `SELECT p.*, pr.ean, pr.name AS product_name, pr.brand, pr.quantity_value, pr.quantity_unit,
                s.external_id, s.osm_id, s.name AS store_name, s.street, s.postcode, s.city, s.lat, s.lon
         FROM prices p
         JOIN products pr ON pr.id = p.product_id
         LEFT JOIN stores s ON s.id = p.store_id
         WHERE ${where.join(' AND ')}
         ORDER BY p.observed_at DESC
         LIMIT 5000`,
      )
      .all(...args);

    const latest = new Map();
    for (const r of rows) {
      const storeKey = r.store_id ?? `chain:${r.chain}`;
      const key = `${r.product_id}|${storeKey}`;
      const prev = latest.get(key);
      // Newest observation wins; on the same day an offer beats the regular price.
      if (!prev || (r.observed_at.slice(0, 10) === prev.observed_at.slice(0, 10) && r.is_offer && !prev.is_offer && r.price_cents < prev.price_cents)) {
        latest.set(key, r);
      }
    }

    let out = [...latest.values()];
    if (near) {
      out = out.filter((r) => r.lat == null || distanceKm(near.lat, near.lng, r.lat, r.lon) <= radiusKm);
    }
    out.sort((a, b) => a.price_cents - b.price_cents);
    return out.slice(0, limit).map((r) => ({
      priceId: r.id,
      product: {
        id: r.product_id,
        ean: r.ean,
        name: r.product_name,
        brand: r.brand,
        quantity: r.quantity_value == null ? null : { value: r.quantity_value, unit: r.quantity_unit },
      },
      chain: r.chain,
      store:
        r.store_id == null
          ? null
          : {
              id: r.store_id,
              externalId: r.external_id,
              osmId: r.osm_id,
              name: r.store_name,
              street: r.street,
              postcode: r.postcode,
              city: r.city,
              lat: r.lat,
              lng: r.lon,
              distanceKm: near && r.lat != null ? Math.round(distanceKm(near.lat, near.lng, r.lat, r.lon) * 10) / 10 : null,
            },
      chainWide: r.store_id == null,
      priceCents: r.price_cents,
      regularPriceCents: r.regular_price_cents,
      unitPriceCents: r.unit_price_cents,
      unit: r.unit,
      isOffer: !!r.is_offer,
      validTo: r.valid_to,
      source: r.source,
      observedAt: r.observed_at,
    }));
  }

  // Browse everything nearby (no search term needed): current offers by default, or all latest prices.
  // Used by the app's "Angebote stöbern" view. Chain-wide prices (store_id NULL) are always returned;
  // the main server decides whether that chain has a branch near the list.
  function browsePrices({ near = null, radiusKm = 10, chains = null, text = null, onlyOffers = true, maxAgeDays, limit = 2000 } = {}) {
    const ageDays = Number(maxAgeDays) || (onlyOffers ? 21 : 60);
    const where = ['(p.valid_to IS NULL OR p.valid_to >= ?)', "p.observed_at >= datetime('now', ?)"];
    const args = [today(), `-${ageDays} days`];
    if (text) {
      for (const t of tokens(text)) {
        where.push("(' ' || pr.name_norm || ' ') LIKE ?");
        args.push(`%${t}%`);
      }
    }
    if (chains?.length) {
      where.push(`p.chain IN (${chains.map(() => '?').join(', ')})`);
      args.push(...chains);
    }
    const rows = db
      .prepare(
        `SELECT p.*, pr.ean, pr.name AS product_name, pr.brand, pr.quantity_value, pr.quantity_unit,
                s.osm_id, s.name AS store_name, s.street, s.postcode, s.city, s.lat, s.lon
         FROM prices p
         JOIN products pr ON pr.id = p.product_id
         LEFT JOIN stores s ON s.id = p.store_id
         WHERE ${where.join(' AND ')}
         ORDER BY p.observed_at DESC, p.id DESC
         LIMIT 50000`,
      )
      .all(...args);

    // Latest observation per product and store (or chain), as in findPrices.
    const latest = new Map();
    for (const r of rows) {
      const key = `${r.product_id}|${r.store_id ?? `chain:${r.chain}`}`;
      const prev = latest.get(key);
      if (!prev || (r.observed_at.slice(0, 10) === prev.observed_at.slice(0, 10) && r.is_offer && !prev.is_offer && r.price_cents < prev.price_cents)) {
        latest.set(key, r);
      }
    }

    const out = [];
    for (const r of latest.values()) {
      // An offer that was replaced by a newer regular price is over.
      if (onlyOffers && !r.is_offer) continue;
      let dist = null;
      if (near && r.lat != null && r.lon != null) {
        dist = distanceKm(near.lat, near.lng, r.lat, r.lon);
        if (dist > radiusKm) continue;
      }
      out.push({
        priceId: r.id,
        product: {
          id: r.product_id,
          ean: r.ean,
          name: r.product_name,
          brand: r.brand,
          quantity: r.quantity_value == null ? null : { value: r.quantity_value, unit: r.quantity_unit },
        },
        chain: r.chain,
        store:
          r.store_id == null
            ? null
            : {
                id: r.store_id,
                osmId: r.osm_id,
                name: r.store_name,
                street: r.street,
                postcode: r.postcode,
                city: r.city,
                distanceKm: dist == null ? null : Math.round(dist * 10) / 10,
              },
        chainWide: r.store_id == null,
        priceCents: r.price_cents,
        regularPriceCents: r.regular_price_cents,
        unitPriceCents: r.unit_price_cents,
        unit: r.unit,
        isOffer: !!r.is_offer,
        validTo: r.valid_to,
        source: r.source,
        observedAt: r.observed_at,
      });
    }
    out.sort((a, b) => a.priceCents - b.priceCents || a.priceId - b.priceId);
    return out.slice(0, Math.max(1, Math.min(Number(limit) || 2000, 5000)));
  }

  function status() {
    const counts = db
      .prepare('SELECT source, COUNT(*) AS n, MAX(observed_at) AS newest FROM prices GROUP BY source ORDER BY source')
      .all();
    const runs = db
      .prepare(
        `SELECT r.* FROM import_runs r
         JOIN (SELECT source, MAX(id) AS id FROM import_runs GROUP BY source) last ON last.id = r.id
         ORDER BY r.source`,
      )
      .all();
    return {
      products: db.prepare('SELECT COUNT(*) AS n FROM products').get().n,
      stores: db.prepare("SELECT COUNT(*) AS n FROM stores WHERE external_id <> '*'").get().n,
      prices: counts.map((c) => ({ source: c.source, count: c.n, newest: c.newest })),
      lastRuns: runs.map((r) => ({
        source: r.source,
        startedAt: r.started_at,
        finishedAt: r.finished_at,
        ok: r.ok == null ? null : !!r.ok,
        imported: r.imported,
        message: r.message,
      })),
    };
  }

  return { upsertProduct, upsertStore, addPrice, transaction, run, findPrices, browsePrices, status };
}
