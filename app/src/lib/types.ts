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

/** Vorschlag beim Eintippen: aus eurer Historie oder aus der Preis-Datenbank. */
export type Suggestion = {
  name: string;
  quantity: string | null;
  source: 'history' | 'product';
  timesUsed?: number;
  brand?: string | null;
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
