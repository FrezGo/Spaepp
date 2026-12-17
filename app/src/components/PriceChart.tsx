import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import type { TrackerPoint } from '@/lib/types';
import { type, usePalette } from '@/lib/ui';

export const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

const DAY = 86_400_000;
const dayMs = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).getTime();
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

/** Treppenlinie: ein Preis gilt, bis ein neuer beobachtet wird (bis heute fortgeführt). */
function buildPath(points: { x: number; y: number }[], endX: number) {
  let d = '';
  points.forEach((p, i) => {
    if (i === 0) d += `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    else d += ` H${p.x.toFixed(1)} V${p.y.toFixed(1)}`;
  });
  return `${d} H${endX.toFixed(1)}`;
}

/**
 * Preisverlauf als Treppenlinie mit Fläche darunter (M3 Expressive: weiche Enden, tonale Fläche).
 * compact = kleine Sparkline ohne Beschriftung für die Startseite.
 */
export function PriceChart({ history, days, height = 180, compact = false }: { history: TrackerPoint[]; days: number; height?: number; compact?: boolean }) {
  const palette = usePalette();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  // Einmal beim Anzeigen festhalten (Render muss rein bleiben); die Seite lädt eh neu.
  const [now] = useState(() => Date.now());
  const from = now - days * DAY;
  // Den letzten Preis vor dem Zeitraum als Startwert nehmen, damit die Linie links nicht leer ist.
  const before = [...history].reverse().find((h) => dayMs(h.date) < from);
  const inRange = history.filter((h) => dayMs(h.date) >= from);
  const pts = [...(before ? [{ ...before, date: new Date(from).toISOString() }] : []), ...inRange];

  const padL = compact ? 4 : 8;
  const padR = compact ? 4 : 8;
  const padT = compact ? 6 : 14;
  const padB = compact ? 6 : 26;
  const values = pts.map((p) => p.priceCents);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 0;
  const span = Math.max(max - min, 100); // mind. 1 € Spanne, sonst wirkt jeder Cent wie ein Absturz
  const lo = min - (span - (max - min)) / 2 - span * 0.12;
  const hi = lo + span * 1.24;
  const w = Math.max(width - padL - padR, 1);
  const h = height - padT - padB;
  const x = (ms: number) => padL + ((ms - from) / (now - from)) * w;
  const y = (c: number) => padT + (1 - (c - lo) / (hi - lo)) * h;

  const xy = pts.map((p) => ({ x: Math.max(padL, x(dayMs(p.date))), y: y(p.priceCents) }));
  const endX = padL + w;
  const line = xy.length ? buildPath(xy, endX) : '';
  const area = xy.length ? `${line} V${padT + h} H${xy[0].x.toFixed(1)} Z` : '';
  const lowest = inRange.length ? inRange.reduce((m, p) => (p.priceCents < m.priceCents ? p : m)) : null;
  const last = xy.at(-1);

  return (
    <View onLayout={onLayout} style={{ height }} accessibilityRole="image" accessibilityLabel={describe(pts, days)}>
      {width > 0 && xy.length ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.primary} stopOpacity={compact ? 0.22 : 0.28} />
              <Stop offset="1" stopColor={palette.primary} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {!compact ? (
            <>
              <Line x1={padL} x2={endX} y1={y(min)} y2={y(min)} stroke={palette.outlineVariant} strokeWidth={1} strokeDasharray="4 6" />
              <Line x1={padL} x2={endX} y1={y(max)} y2={y(max)} stroke={palette.outlineVariant} strokeWidth={1} strokeDasharray="4 6" />
            </>
          ) : null}
          <Path d={area} fill="url(#fill)" />
          <Path d={line} fill="none" stroke={palette.primary} strokeWidth={compact ? 3 : 4} strokeLinecap="round" strokeLinejoin="round" />
          {!compact && lowest ? (
            <Circle cx={Math.max(padL, x(dayMs(lowest.date)))} cy={y(lowest.priceCents)} r={6} fill={palette.surfaceContainerLowest} stroke={palette.primary} strokeWidth={3} />
          ) : null}
          {last ? <Circle cx={endX} cy={last.y} r={compact ? 4.5 : 7} fill={palette.primary} /> : null}
        </Svg>
      ) : null}
      {!compact && width > 0 && xy.length ? (
        <>
          <Text style={[type.hint, { position: 'absolute', left: padL, bottom: 0, color: palette.onSurfaceVariant }]}>{shortDate(from)}</Text>
          <Text style={[type.hint, { position: 'absolute', right: padR, bottom: 0, color: palette.onSurfaceVariant }]}>heute</Text>
          <Text style={[type.hint, { position: 'absolute', left: padL + 2, top: Math.max(0, y(max) - 20), color: palette.onSurfaceVariant }]}>{euro(max)}</Text>
          {max !== min ? (
            <Text style={[type.hint, { position: 'absolute', left: padL + 2, top: y(min) + 2, color: palette.onSurfaceVariant }]}>{euro(min)}</Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function describe(pts: TrackerPoint[], days: number) {
  if (!pts.length) return `Keine Preise in den letzten ${days} Tagen`;
  const vals = pts.map((p) => p.priceCents);
  return `Preisverlauf der letzten ${days} Tage: zwischen ${euro(Math.min(...vals))} und ${euro(Math.max(...vals))}, zuletzt ${euro(vals.at(-1)!)}`;
}
