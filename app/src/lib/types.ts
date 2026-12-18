export type User = { id: string; email: string; name: string };

export type Location = { label: string | null; lat: number; lng: number };

export type ShoppingList = {
  id: string;
  name: string;
  ownerId: string;
  location: Location | null;
  updatedAt: string;
  createdAt: string;
};

export type Item = {
  id: string;
  listId: string;
  name: string;
  quantity: string | null;
  checked: boolean;
  position: number;
  createdBy: string | null;
  /** Wer den Artikel abgehakt hat (null, solange er offen ist) */
  checkedBy?: string | null;
  checkedAt?: string | null;
  updatedAt: string;
  /** Kategorie aus dem Katalog (z. B. „Obst“); null = Sonstiges */
  category: string | null;
};

/** Einer der letzten 5 gelöschten Artikel einer Liste (Papierkorb). */
export type DeletedItem = {
  id: string;
  listId: string;
  name: string;
  quantity: string | null;
  category: string | null;
  deletedBy: string | null;
  deletedAt: string;
};

export type Member = { id: string; name: string };

/** Produkt zu einem gescannten Strichcode (GET /api/barcode/:code). */
export type BarcodeProduct = {
  /** Name für die Liste: Marke + Produktname */
  name: string;
  productName: string | null;
  brand: string | null;
  /** Packungsgröße, z. B. „1 l“ */
  size: string | null;
  imageUrl: string | null;
  source: 'prices' | 'openfoodfacts' | 'openbeautyfacts' | 'openproductsfacts';
};

export type BarcodeResult = { code: string; found: boolean; product: BarcodeProduct | null };

/**
 * Vorschlag beim Eintippen: aus eurer Historie, eine Überkategorie (z. B. „Obst“),
 * ein allgemeines Produkt aus dem Grundkatalog oder ein Produkt aus der Preis-Datenbank.
 */
export type Suggestion = {
  name: string;
  quantity: string | null;
  source: 'history' | 'category' | 'catalog' | 'product';
  timesUsed?: number;
  brand?: string | null;
  /** Bei 'catalog': die Überkategorie, z. B. „Obst“ */
  category?: string;
  /** Bei 'category': Beispiele aus der Kategorie */
  members?: string[];
};

export type ServerEvent =
  | { type: 'hello'; userId: string }
  | { type: 'list.updated'; listId: string; list: ShoppingList }
  | { type: 'list.deleted'; listId: string }
  | { type: 'members.changed'; listId: string }
  | { type: 'item.upserted'; listId: string; item: Item }
  | { type: 'item.deleted'; listId: string; itemId: string }
  | { type: 'trash.changed'; listId: string }
  | { type: 'alerts.changed' }
  | { type: 'pong' }
  /** Von der App selbst: Verbindung war weg oder App war im Hintergrund, bitte neu laden. */
  | { type: 'resync' };

export type ComparePrice = {
  priceCents: number;
  regularPriceCents: number | null;
  isOffer: boolean;
  validTo: string | null;
  productName: string | null;
  brand: string | null;
  source: string;
  observedAt: string;
  /** store: seen in this store · chain: same price in all branches · branch: seen in another branch nearby */
  match: 'store' | 'chain' | 'branch';
};

export type CompareStore = {
  store: { id: string; osmId: string | null; name: string; chain: string; chainName: string | null; address: string | null; distanceKm: number | null };
  totalCents: number;
  pricedCount: number;
  missingCount: number;
  priced: { itemId: string; name: string; quantity: string | null; price: ComparePrice }[];
  missing: { itemId: string; name: string }[];
};

export type CompareResult = {
  stores: CompareStore[];
  storesWithoutPrices: number;
  storesTotal: number;
  storesStale: boolean;
  itemCount: number;
  radiusKm: number;
  attribution: string;
};

/** Ein Angebot (oder Preis) im Umkreis, zum Stöbern. */
export type Offer = {
  id: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  chain: string;
  chainName: string;
  /** allBranches: Preis gilt in allen Filialen der Kette, name/distanceKm sind dann der nächste Markt */
  store: { name: string | null; address: string | null; distanceKm: number | null; allBranches: boolean };
  priceCents: number;
  regularPriceCents: number | null;
  discountPercent: number | null;
  unitPriceCents: number | null;
  unit: string | null;
  isOffer: boolean;
  validTo: string | null;
  source: string;
  observedAt: string;
};

export type OfferSort = 'discount' | 'price' | 'name';

export type OffersResult = {
  offers: Offer[];
  total: number;
  offset: number;
  hasMore: boolean;
  chains: { key: string; name: string; count: number; distanceKm: number | null }[];
  onlyOffers: boolean;
  radiusKm: number;
  storesTotal: number | null;
  storesStale: boolean;
  attribution: string;
};

/** Ein aktueller Preis im Preis-Tracker (z. B. Kasten Paulaner Spezi) bei einem Markt. */
export type TrackerPrice = {
  id: string;
  chain: string;
  chainName: string;
  store: { name: string | null; address: string | null; distanceKm: number | null; allBranches: boolean };
  productName: string;
  priceCents: number;
  regularPriceCents: number | null;
  isOffer: boolean;
  validTo: string | null;
  source: string;
  observedAt: string;
};

export type TrackerPoint = { date: string; priceCents: number; chain: string; chainName: string; isOffer: boolean };

export type TrackerResult = {
  product: { id: string; name: string; size: string };
  list: { id: string; name: string; locationLabel: string | null };
  lists: { id: string; name: string; locationLabel: string | null }[];
  radiusKm: number;
  best: TrackerPrice | null;
  current: TrackerPrice[];
  /** Günstigster beobachteter Preis pro Tag, älteste zuerst */
  history: TrackerPoint[];
  historyDays: number;
  stats: {
    lowestCents: number;
    lowestDate: string;
    lowestChainName: string;
    highestCents: number;
    averageCents: number;
    observations: number;
  } | null;
  stores: { osmId: string; name: string; chain: string | null; chainName: string | null; address: string | null; distanceKm: number | null }[];
  storesStale: boolean;
  pricesAvailable: boolean;
  attribution: string;
};

/** Aktuelles Angebot für einen wiederkehrenden Artikel im Umkreis der Liste. */
export type RecurringOffer = {
  productName: string | null;
  brand: string | null;
  chain: string;
  chainName: string | null;
  storeName: string | null;
  allBranches: boolean;
  priceCents: number;
  regularPriceCents: number | null;
  discountPercent: number | null;
  validTo: string | null;
  source: string;
  observedAt: string;
};

/** Regelmäßig gekaufter Artikel, der wieder fällig oder gerade im Angebot ist. */
export type RecurringSuggestion = {
  key: string;
  name: string;
  quantity: string | null;
  timesBought: number;
  lastBoughtAt: string;
  daysSince: number;
  /** Üblicher Abstand zwischen zwei Käufen in Tagen (null, solange zu wenig Käufe) */
  intervalDays: number | null;
  dueInDays: number | null;
  due: boolean;
  offer: RecurringOffer | null;
  reason: 'due' | 'offer' | 'both';
};

// ---------- Preisalarm ----------

export type AlertPrice = {
  priceId: number;
  productName: string;
  quantity: string | null;
  chain: string;
  chainName: string | null;
  store: { name: string; address: string | null; distanceKm: number | null; allBranches: boolean };
  priceCents: number;
  regularPriceCents: number | null;
  isOffer: boolean;
  validTo: string | null;
  source: string;
  observedAt: string;
};

export type PriceAlert = {
  id: string;
  query: string;
  targetCents: number;
  active: boolean;
  listId: string | null;
  location: { listId: string; listName: string; label: string | null } | null;
  best: AlertPrice | null;
  /** Gesetzt, wenn der beste Preis den Wunschpreis erreicht; key ändert sich bei jedem neuen Treffer. */
  hit: (AlertPrice & { key: string }) | null;
  matches: number;
  createdAt: string;
};

export type AlertsResult = {
  alerts: PriceAlert[];
  lists: { id: string; name: string; locationLabel: string | null }[];
  radiusKm: number;
  pricesAvailable: boolean;
};
