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
  updatedAt: string;
};

export type Member = { id: string; name: string };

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
  | { type: 'item.deleted'; listId: string; itemId: string };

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
