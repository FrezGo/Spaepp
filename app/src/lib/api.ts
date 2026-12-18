import type { AlertPrice, AlertsResult, PriceAlert, BarcodeResult, CompareResult, DeletedItem, Item, Location, Member, OfferSort, OffersResult, RecurringSuggestion, ShoppingList, Suggestion, TrackerResult, User } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function normalizeServerUrl(input: string): string {
  let url = input.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url;
}

export function createApi(serverUrl: string, token: string | null) {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(serverUrl + path, {
        method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError(0, 'Server nicht erreichbar. Stimmt die Adresse?');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (typeof data.error === 'string' && data.error) throw new ApiError(res.status, data.error);
      // No JSON error from Späpp: the answer came from the tunnel or proxy in between (e.g. Cloudflare 502/524).
      if (res.status >= 500) {
        throw new ApiError(res.status, `Der Server hat gerade nicht geantwortet (Fehler ${res.status}). Bitte gleich nochmal versuchen.`);
      }
      throw new ApiError(res.status, `Fehler ${res.status}`);
    }
    return data as T;
  }

  return {
    health: () => request<{ ok: boolean }>('GET', '/api/health'),
    register: (b: { name: string; email: string; password: string; registrationCode?: string }) =>
      request<{ token: string; user: User }>('POST', '/api/auth/register', b),
    login: (b: { email: string; password: string }) =>
      request<{ token: string; user: User }>('POST', '/api/auth/login', b),
    logout: () => request('POST', '/api/auth/logout'),
    me: () => request<{ user: User }>('GET', '/api/me'),

    lists: () => request<{ lists: ShoppingList[] }>('GET', '/api/lists'),
    createList: (name: string, location: Location | null) =>
      request<{ list: ShoppingList }>('POST', '/api/lists', { name, location }),
    getList: (id: string) =>
      request<{ list: ShoppingList; members: Member[]; items: Item[] }>('GET', `/api/lists/${id}`),
    updateList: (id: string, patch: { name?: string; location?: Location | null }) =>
      request<{ list: ShoppingList }>('PATCH', `/api/lists/${id}`, patch),
    deleteList: (id: string) => request('DELETE', `/api/lists/${id}`),
    /** days: how long the code works; null = never expires. */
    createInvite: (id: string, days: number | null = 7) =>
      request<{ code: string; expiresAt: string | null }>('POST', `/api/lists/${id}/invites`, { days }),
    acceptInvite: (code: string) =>
      request<{ list: ShoppingList }>('POST', `/api/invites/${encodeURIComponent(code.trim())}/accept`),
    removeMember: (listId: string, userId: string) => request('DELETE', `/api/lists/${listId}/members/${userId}`),

    addItem: (listId: string, name: string, quantity: string | null) =>
      request<{ item: Item }>('POST', `/api/lists/${listId}/items`, { name, quantity }),
    updateItem: (id: string, patch: Partial<Pick<Item, 'name' | 'quantity' | 'checked' | 'category'>>) =>
      request<{ item: Item }>('PATCH', `/api/items/${id}`, patch),
    deleteItem: (id: string) => request('DELETE', `/api/items/${id}`),
    deletedItems: (listId: string) => request<{ deleted: DeletedItem[] }>('GET', `/api/lists/${listId}/deleted`),
    restoreDeleted: (listId: string, deletedId: string) =>
      request<{ item: Item }>('POST', `/api/lists/${listId}/deleted/${deletedId}/restore`),
    suggestions: (q: string, listId?: string, limit?: number) =>
      request<{ suggestions: Suggestion[] }>(
        'GET',
        `/api/suggestions?q=${encodeURIComponent(q)}${listId ? `&listId=${encodeURIComponent(listId)}` : ''}${limit ? `&limit=${limit}` : ''}`,
      ),

    recurring: (listId: string) =>
      request<{ suggestions: RecurringSuggestion[] }>('GET', `/api/lists/${listId}/recurring`),
    dismissRecurring: (listId: string, key: string) =>
      request<{ ok: boolean; until: string }>('POST', `/api/lists/${listId}/recurring/dismiss`, { key }),

    compare: (listId: string) => request<CompareResult>('GET', `/api/lists/${listId}/compare`),
    offers: (listId: string, o: { q?: string; chain?: string | null; sort?: OfferSort; all?: boolean; offset?: number; limit?: number } = {}) => {
      const params = new URLSearchParams();
      if (o.q?.trim()) params.set('q', o.q.trim());
      if (o.chain) params.set('chain', o.chain);
      if (o.sort) params.set('sort', o.sort);
      if (o.all) params.set('all', '1');
      if (o.offset) params.set('offset', String(o.offset));
      if (o.limit) params.set('limit', String(o.limit));
      const qs = params.toString();
      return request<OffersResult>('GET', `/api/lists/${listId}/offers${qs ? `?${qs}` : ''}`);
    },
    tracker: (productId: string, listId?: string | null) =>
      request<TrackerResult>('GET', `/api/tracker/${productId}${listId ? `?listId=${encodeURIComponent(listId)}` : ''}`),
    reportTrackerPrice: (
      productId: string,
      b: { listId: string; storeOsmId?: string | null; storeName?: string | null; priceCents: number; isOffer: boolean },
    ) => request<{ ok: boolean }>('POST', `/api/tracker/${productId}/prices`, b),
    alerts: () => request<AlertsResult>('GET', '/api/alerts'),
    alertPreview: (q: string, listId?: string | null) =>
      request<{ query: string; prices: AlertPrice[]; location: { listId: string; listName: string; label: string | null } }>(
        'GET',
        `/api/alerts/preview?q=${encodeURIComponent(q)}${listId ? `&listId=${encodeURIComponent(listId)}` : ''}`,
      ),
    createAlert: (b: { query: string; targetCents: number; listId?: string | null }) =>
      request<{ alert: PriceAlert }>('POST', '/api/alerts', b),
    updateAlert: (id: string, patch: { query?: string; targetCents?: number; active?: boolean; listId?: string | null }) =>
      request<{ alert: PriceAlert }>('PATCH', `/api/alerts/${id}`, patch),
    deleteAlert: (id: string) => request('DELETE', `/api/alerts/${id}`),
    barcode: (code: string) => request<BarcodeResult>('GET', `/api/barcode/${encodeURIComponent(code)}`),
    geocode: (q: string) => request<{ results: Location[] }>('GET', `/api/geocode?q=${encodeURIComponent(q)}`),
  };
}

export type Api = ReturnType<typeof createApi>;
