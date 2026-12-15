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

export type ServerEvent =
  | { type: 'hello'; userId: string }
  | { type: 'list.updated'; listId: string; list: ShoppingList }
  | { type: 'list.deleted'; listId: string }
  | { type: 'members.changed'; listId: string }
  | { type: 'item.upserted'; listId: string; item: Item }
  | { type: 'item.deleted'; listId: string; itemId: string };
