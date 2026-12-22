# Späpp Preis-Importer

Ein kleiner Dienst, der neben dem Späpp-Server läuft. Er sammelt Supermarktpreise in `/data/prices.db`:

| Quelle | Was | Wie oft | Status |
|---|---|---|---|
| **Open Prices** (Open Food Facts, ODbL) | Von Nutzern erfasste Preise je Laden, rund um die Standorte eurer Listen | täglich | stabil, offizielle API |
| **Aldi Süd** | Preise des Online-Sortiments (bundesweit gleich) für alles, was auf euren Listen steht | täglich | inoffiziell, kann brechen |
| **REWE** | Preise je Markt | täglich, nur wenn eingeschaltet | experimentell, REWE blockt oft Bots |
| **Eigene Preise** | Was ihr in der App eintippt | sofort | stabil |

Jeder Preis wird mit Quelle und Datum gespeichert, damit die App anzeigen kann, woher er kommt und wie alt er ist. Abgelaufene Angebote und Preise älter als 120 Tage werden bei Abfragen ignoriert.

Gesucht wird nach den Produktnamen auf euren Listen (aus `spaepp.db`, nur lesend). Solange noch keine Liste Einträge hat, nimmt der Importer 20 Grundnahrungsmittel (Milch, Butter, Eier, …).

## Einstellungen (in `deploy/compose.yaml`)

| Variable | Standard | Bedeutung |
|---|---|---|
| `SOURCES` | `openprices,aldi-sued` | Welche Quellen laufen. `rewe` anhängen zum Testen. |
| `IMPORT_HOUR` | `4` | Uhrzeit des täglichen Imports (mit `TZ: Europe/Berlin`). |
| `REWE_MARKETS` | leer | REWE-Marktnummern, kommagetrennt. |
| `AREAS` | leer | Zusätzliche Gebiete `lat,lng;lat,lng`. Standard: Standorte eurer Listen. |
| `RADIUS_KM` | `15` | Umkreis für Open Prices. |
| `EXTRA_TERMS` | leer | Zusätzliche Suchbegriffe, kommagetrennt. |
| `ASSORTMENT_PER_RUN` | `80` | Begriffe aus dem Grundsortiment (`src/assortment.js`) pro Lauf, jeden Tag die nächsten. So kennt die App auch Produkte, die noch auf keiner Liste standen. `0` schaltet es ab. |
| `ALDI_SUED_SERVICE_POINT` | `B384` | Aldi-Filiale für die Online-Preise. |

## Interne API (Port 8081, nur im Docker-Netz)

- `GET /health` → `{ ok: true }`
- `GET /status` → Anzahl Produkte/Läden/Preise je Quelle und das Ergebnis des letzten Imports je Quelle
- `GET /prices?q=milch` oder `?ean=4061458012345`, optional `&chain=lidl&near=52.52,13.40&radiusKm=10`
  → neuester gültiger Preis je Produkt und Laden (bzw. kettenweit), günstigster zuerst
- `POST /prices/lookup` `{ terms: ["Milch","Butter"], near: {lat,lng}, radiusKm: 10 }`
- `POST /offers` `{ near: {lat,lng}, radiusKm: 10, q?: "kaffee", chains?: ["lidl"], onlyOffers?: true }` → alle aktuellen Angebote (oder mit `onlyOffers: false` alle neuesten Preise) im Umkreis, kettenweite Preise inklusive. Für „Angebote stöbern“ in der App.
  → je Begriff alle Treffer und `cheapestByChain`
- `POST /prices` (eigene Preise) `{ productName | ean, chain, priceCents, storeOsmId?, storeName?, storeLat?, storeLng?, quantity?, brand?, isOffer?, validTo?, observedAt?, userId? }` → `201 { id, productId, storeId }`
- `POST /import/run` `{ source?: "openprices" | "aldi-sued" | "rewe" }` → startet einen Import sofort

Ein Preis mit `store: null` / `chainWide: true` gilt in allen Filialen der Kette (z. B. Aldi Süd).
Läden aus Open Prices und mit `storeOsmId` tragen die OpenStreetMap-ID (`node/123`), passend zur Marktsuche im Umkreis.

## Tabellen in `prices.db` (für lesenden Zugriff)

- `products(id, ean, source_key, name, name_norm, brand, quantity_value, quantity_unit)` – Mengen in `g`, `ml` oder `stk`
- `stores(id, chain, external_id, osm_id, name, street, postcode, city, lat, lon)`
- `prices(id, product_id, store_id NULL=kettenweit, chain, price_cents, regular_price_cents, unit_price_cents, unit, is_offer, valid_to, source, source_ref, user_id, observed_at)`
- `import_runs(id, source, started_at, finished_at, ok, imported, message)`

## Entwickeln

```
cd importer
npm test                      # Tests, ohne Internet
PRICES_DB_PATH=./data/prices.db APP_DB_PATH=../server/data/spaepp.db npm run import-once
```

Keine npm-Abhängigkeiten: nur Node 22 (`node:sqlite`, `node:http`, `fetch`).
Open-Prices-Daten stehen unter der ODbL: in der App bei solchen Preisen „Quelle: Open Prices / Open Food Facts“ anzeigen.
