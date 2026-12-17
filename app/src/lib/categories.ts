import type { Item } from './types';

/**
 * Kategorien in der Reihenfolge, in der man sie im Supermarkt meist antrifft.
 * Muss zu den Namen in server/src/suggestions/catalog.js passen.
 */
export const CATEGORIES = [
  'Obst',
  'Gemüse',
  'Brot & Backwaren',
  'Milch',
  'Käse',
  'Eier',
  'Fleisch',
  'Wurst & Aufschnitt',
  'Fisch',
  'Vegetarisch & Vegan',
  'Nudeln, Reis & Getreide',
  'Backen',
  'Frühstück',
  'Konserven & Fertiggerichte',
  'Gewürze & Soßen',
  'Süßes & Snacks',
  'Getränke',
  'Tiefkühl',
  'Baby',
  'Drogerie',
  'Haushalt',
  'Tierbedarf',
] as const;

export const OTHER = 'Sonstiges';

/** Artikel nach Kategorie gruppiert, Gruppen in Laufweg-Reihenfolge, „Sonstiges“ zuletzt. */
export function groupByCategory(items: Item[]): { category: string; items: Item[] }[] {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.category && (CATEGORIES as readonly string[]).includes(item.category) ? item.category : OTHER;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const order = [...CATEGORIES, OTHER] as string[];
  return [...groups.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([category, list]) => ({ category, items: list }));
}
