import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Api } from '@/lib/api';
import type { Suggestion } from '@/lib/types';
import { Icon, font, usePalette, segmentRadius, shape } from '@/lib/ui';

// Farben und Formen aus dem Design-System (Material 3 Expressive).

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
  const palette = usePalette();
  const c = { ...palette, surface: palette.surfaceContainerLowest };
  const suggestions = useSuggestions(api, query, listId, max);
  if (!suggestions.length) return null;
  const shown = suggestions.slice(0, max);

  return (
    <View accessibilityRole="menu" accessibilityLabel="Vorschläge" style={{ gap: shape.groupGap }}>
      {shown.map((s, i) => {
        const detail = describe(s);
        return (
          <Pressable
            key={`${s.source}:${s.name}`}
            accessibilityRole="menuitem"
            accessibilityLabel={`${s.name} hinzufügen`}
            onPress={() => onPick(s.name, s.quantity)}
            style={({ pressed }) => ({
              backgroundColor: pressed ? c.secondaryContainer : c.surface,
              ...segmentRadius(i, shown.length),
              paddingHorizontal: 18,
              paddingVertical: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            })}
          >
            <View style={{ width: 20, alignItems: 'center' }}>
              {s.source === 'category' ? (
                <Icon name="list" size={18} color={c.primary} />
              ) : (
                <Text style={{ fontSize: 16, textAlign: 'center', color: c.onSurfaceVariant }}>{s.source === 'history' ? '↺' : '＋'}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: font.medium, fontSize: 17, lineHeight: 22, color: c.onSurface }}>
                <Highlight text={s.name} query={query} />
              </Text>
              {detail ? (
                <Text numberOfLines={1} style={{ fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: c.onSurfaceVariant }}>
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

/** Zweite Zeile unter dem Namen: woher der Vorschlag kommt. */
function describe(s: Suggestion): string {
  switch (s.source) {
    case 'history':
      return [s.quantity, s.timesUsed && s.timesUsed > 1 ? `${s.timesUsed}× gekauft` : 'schon mal gekauft'].filter(Boolean).join(' · ');
    case 'category':
      return s.members?.length ? `Kategorie · ${s.members.slice(0, 4).join(', ')} …` : 'Kategorie';
    case 'catalog':
      return s.category ?? '';
    default:
      return s.brand ?? 'aus Preisdaten';
  }
}

/** Hebt den eingetippten Teil fett hervor. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <Text style={{ fontFamily: font.extrabold }}>{text.slice(at, at + q.length)}</Text>
      {text.slice(at + q.length)}
    </>
  );
}

/** Holt Vorschläge mit 150 ms Entprellung; alte Antworten werden verworfen. */
export function useSuggestions(api: Api, query: string, listId?: string, limit?: number): Suggestion[] {
  const [result, setResult] = useState<{ q: string; list: Suggestion[] }>({ q: '', list: [] });
  const latest = useRef(0);
  const q = query.trim();

  useEffect(() => {
    const ticket = ++latest.current;
    if (!q) return;
    const timer = setTimeout(() => {
      api.suggestions(q, listId, limit).then(
        ({ suggestions }) => {
          if (ticket === latest.current) setResult({ q, list: suggestions });
        },
        () => {
          if (ticket === latest.current) setResult({ q, list: [] }); // Vorschläge sind optional, Fehler still ignorieren
        },
      );
    }, 150);
    return () => clearTimeout(timer);
  }, [api, q, listId, limit]);

  // Alte Treffer nur zeigen, solange sie zur Eingabe passen (beim Weitertippen), sonst ausblenden.
  if (!q || !result.q || !q.toLowerCase().startsWith(result.q.toLowerCase())) return [];
  return result.list;
}
