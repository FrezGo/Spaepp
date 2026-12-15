import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Api } from '@/lib/api';
import type { Suggestion } from '@/lib/types';

// Werte aus design/theme.js (Material 3 Expressive). Beim Design-Umbau gegen '@/lib/theme' tauschen.
const c = {
  surface: '#FFFFFF',
  outlineVariant: '#BFD3C3',
  onSurface: '#161D18',
  onSurfaceVariant: '#3F4941',
  secondaryContainer: '#D2E8D6',
  onSecondaryContainer: '#0F1F15',
};
const outer = 24;
const inner = 6;

/**
 * Vorschlagsliste unter einem Eingabefeld für Artikel.
 * Fragt den Server nach dem Tippen kurz ab (Entprellung), zeigt bis zu 6 Treffer
 * und ruft onPick(name, menge) auf, wenn einer angetippt wird.
 * Rendert nichts, solange es keine Treffer gibt.
 */
export function ItemAutocomplete({
  api,
  listId,
  query,
  onPick,
  max = 6,
}: {
  api: Api;
  listId?: string;
  query: string;
  onPick: (name: string, quantity: string | null) => void;
  max?: number;
}) {
  const suggestions = useSuggestions(api, query, listId);
  if (!suggestions.length) return null;
  const shown = suggestions.slice(0, max);

  return (
    <View accessibilityRole="menu" accessibilityLabel="Vorschläge" style={{ gap: 2 }}>
      {shown.map((s, i) => {
        const top = i === 0 ? outer : inner;
        const bottom = i === shown.length - 1 ? outer : inner;
        const detail =
          s.source === 'history'
            ? [s.quantity, s.timesUsed && s.timesUsed > 1 ? `${s.timesUsed}× gekauft` : 'schon mal gekauft'].filter(Boolean).join(' · ')
            : s.brand ?? 'aus Preisdaten';
        return (
          <Pressable
            key={`${s.source}:${s.name}`}
            accessibilityRole="menuitem"
            accessibilityLabel={`${s.name} hinzufügen`}
            onPress={() => onPick(s.name, s.quantity)}
            style={({ pressed }) => ({
              backgroundColor: pressed ? c.secondaryContainer : c.surface,
              borderTopLeftRadius: top,
              borderTopRightRadius: top,
              borderBottomLeftRadius: bottom,
              borderBottomRightRadius: bottom,
              paddingHorizontal: 18,
              paddingVertical: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            })}
          >
            <Text style={{ fontSize: 16, width: 20, textAlign: 'center', color: c.onSurfaceVariant }}>
              {s.source === 'history' ? '↺' : '＋'}
            </Text>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 17, lineHeight: 22, fontWeight: '500', color: c.onSurface }}>
                <Highlight text={s.name} query={query} />
              </Text>
              {detail ? (
                <Text numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: c.onSurfaceVariant }}>
                  {detail}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Hebt den eingetippten Teil fett hervor. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <Text style={{ fontWeight: '800' }}>{text.slice(at, at + q.length)}</Text>
      {text.slice(at + q.length)}
    </>
  );
}

/** Holt Vorschläge mit 150 ms Entprellung; alte Antworten werden verworfen. */
export function useSuggestions(api: Api, query: string, listId?: string): Suggestion[] {
  const [result, setResult] = useState<{ q: string; list: Suggestion[] }>({ q: '', list: [] });
  const latest = useRef(0);
  const q = query.trim();

  useEffect(() => {
    const ticket = ++latest.current;
    if (!q) return;
    const timer = setTimeout(() => {
      api.suggestions(q, listId).then(
        ({ suggestions }) => {
          if (ticket === latest.current) setResult({ q, list: suggestions });
        },
        () => {
          if (ticket === latest.current) setResult({ q, list: [] }); // Vorschläge sind optional, Fehler still ignorieren
        },
      );
    }, 150);
    return () => clearTimeout(timer);
  }, [api, q, listId]);

  // Alte Treffer nur zeigen, solange sie zur Eingabe passen (beim Weitertippen), sonst ausblenden.
  if (!q || !result.q || !q.toLowerCase().startsWith(result.q.toLowerCase())) return [];
  return result.list;
}
