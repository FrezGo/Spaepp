import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { font, segmentRadius, shape, shapes, springs, type, type Palette } from './theme';
import { usePalette } from './appearance';

export { font, type, shape, shapes, segmentRadius, type Palette } from './theme';
export { usePalette, useTheme } from './appearance';

const useNativeDriver = Platform.OS !== 'web';

/** Spring "squish" on press, the M3 Expressive press feedback. */
function usePressScale() {
  const [scale] = useState(() => new Animated.Value(1));
  const to = (v: number) => Animated.spring(scale, { toValue: v, ...springs.spatialFast, useNativeDriver }).start();
  return { scale, onPressIn: () => to(0.95), onPressOut: () => to(1) };
}

// ---------- Icons (Material-style, drawn as strokes) ----------

const ICONS = {
  back: 'M19 12H5M11 6l-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  personAdd: 'M10 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M3 20c0-3.5 3-6 7-6s7 2.5 7 6M19 8v6M16 11h6',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10',
  trash: 'M5 7h14M10 11v6M14 11v6M7 7l1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  join: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11M11 8l4 4-4 4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4',
  gps: 'M12 2v3M12 19v3M2 12h3M19 12h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  alert: 'M12 8v5M12 16.5h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  chevron: 'M9 6l6 6-6 6',
  share: 'M12 15V3M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6',
  cart: 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20h.01M17 20h.01',
  tag: 'M3 12V4h8l9 9-8 8zM7.5 7.5h.01',
  gear: 'M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4',
  moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',
  contrast: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 3v18M12 8h5M12 12h6M12 16h5',
  palette: 'M12 3a9 9 0 0 0 0 18c1.1 0 1.7-.9 1.4-1.8-.4-1.1.3-2.2 1.5-2.2H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10M7.5 11.5h.01M10.5 7.5h.01M15.5 8.5h.01',
  refresh: 'M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  barcode: 'M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M16.5 8v8',
  info: 'M12 11v5M12 8h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color, strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const palette = usePalette();
  color ??= palette.onSurface;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d={ICONS[name]} />
    </Svg>
  );
}

// ---------- Buttons ----------

type Variant = 'primary' | 'tonal' | 'secondary' | 'danger' | 'text' | 'offer';

function buttonColors(palette: Palette): Record<Variant, { bg: string; fg: string }> {
  return {
  primary: { bg: palette.primary, fg: palette.onPrimary },
  tonal: { bg: palette.secondaryContainer, fg: palette.onSecondaryContainer },
  secondary: { bg: palette.secondaryContainer, fg: palette.onSecondaryContainer },
  danger: { bg: palette.errorContainer, fg: palette.onErrorContainer },
  text: { bg: 'transparent', fg: palette.primary },
  offer: { bg: palette.tertiaryContainer, fg: palette.onTertiaryContainer },
  };
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  size = 'm',
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  size?: 's' | 'm' | 'l';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { bg, fg } = buttonColors(usePalette())[variant];
  const press = usePressScale();
  const height = size === 'l' ? 64 : size === 's' ? 40 : 52;
  return (
    <Animated.View style={[{ transform: [{ scale: press.scale }] }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={disabled || loading}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: bg, height, paddingHorizontal: size === 's' ? 16 : 24 },
          pressed && { opacity: 0.88 },
          disabled && { opacity: 0.45 },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={fg} />
        ) : (
          <>
            {icon ? <Icon name={icon} size={size === 's' ? 18 : 20} color={fg} strokeWidth={2.2} /> : null}
            <Text style={[styles.buttonText, { color: fg, fontSize: size === 'l' ? 17 : size === 's' ? 14 : 16 }]}>{title}</Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  variant = 'standard',
  color,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  variant?: 'standard' | 'tonal' | 'filled' | 'toolbar';
  color?: string;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const press = usePressScale();
  const bg =
    variant === 'tonal' ? palette.secondaryContainer : variant === 'filled' ? palette.primaryContainer : 'transparent';
  const fg =
    color ??
    (variant === 'toolbar' ? palette.onToolbar : variant === 'filled' ? palette.onPrimaryContainer : palette.onSurface);
  return (
    <Animated.View style={{ transform: [{ scale: press.scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={4}
        style={({ pressed }) => [styles.iconButton, { backgroundColor: bg }, pressed && { backgroundColor: palette.surfaceContainerHigh }]}
      >
        <Icon name={icon} color={fg} />
      </Pressable>
    </Animated.View>
  );
}

/** Large extended FAB, squircle-shaped as in M3 Expressive. */
export function Fab({ title, icon, onPress, variant = 'offer' }: { title: string; icon: IconName; onPress: () => void; variant?: 'offer' | 'primary' }) {
  const palette = usePalette();
  const styles = useStyles();
  const press = usePressScale();
  const bg = variant === 'offer' ? palette.tertiaryContainer : palette.primaryContainer;
  const fg = variant === 'offer' ? palette.onTertiaryContainer : palette.onPrimaryContainer;
  return (
    <Animated.View style={{ transform: [{ scale: press.scale }] }}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={[styles.fab, { backgroundColor: bg }]}
      >
        <Icon name={icon} color={fg} strokeWidth={2.4} />
        <Text style={[styles.fabText, { color: fg }]}>{title}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Floating toolbar container (dark pill) that sits above the content. */
export function FloatingBar({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.floatingOuter, { bottom: Math.max(16, insets.bottom + 8) }]}>
      <View pointerEvents="box-none" style={[styles.floatingWrap, style]}>
        {children}
      </View>
    </View>
  );
}

// ---------- Inputs & feedback ----------

/**
 * Für Eingabefelder mit Produktnamen: Die Handy-Tastatur soll keine eigenen Wortvorschläge
 * zeigen und sich die eingetippten Produkte nicht merken bzw. per Autofill anbieten.
 * Vorschläge kommen nur vom Server (GET /api/suggestions), nichts davon liegt auf dem Gerät.
 */
export const NO_DEVICE_SUGGESTIONS = {
  autoCorrect: false,
  spellCheck: false,
  autoComplete: 'off',
  importantForAutofill: 'no',
} as const satisfies TextInputProps;

export function Field(props: TextInputProps & { label?: string; icon?: IconName; onCard?: boolean }) {
  const { label, style, icon, onCard, ...rest } = props;
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.fieldBox, onCard && { backgroundColor: palette.surfaceContainer }]}>
        {icon ? <Icon name={icon} size={20} color={palette.onSurfaceVariant} /> : null}
        <TextInput placeholderTextColor={palette.onSurfaceVariant} style={[styles.input, style]} {...rest} />
      </View>
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const palette = usePalette();
  const styles = useStyles();
  if (!children) return null;
  return (
    <View accessibilityRole="alert" style={styles.error}>
      <Icon name="alert" size={20} color={palette.onErrorContainer} />
      <Text style={[type.body, { color: palette.onErrorContainer, flex: 1 }]}>{children}</Text>
    </View>
  );
}

export function Chip({ label, icon, onPress, tone = 'secondary' }: { label: string; icon?: IconName; onPress?: () => void; tone?: 'secondary' | 'offer' | 'info' | 'outline' }) {
  const palette = usePalette();
  const styles = useStyles();
  const tones = {
    secondary: { bg: palette.secondaryContainer, fg: palette.onSecondaryContainer, border: 'transparent' },
    offer: { bg: palette.tertiaryContainer, fg: palette.onTertiaryContainer, border: 'transparent' },
    info: { bg: palette.infoContainer, fg: palette.onInfoContainer, border: 'transparent' },
    outline: { bg: 'transparent', fg: palette.onSurfaceVariant, border: palette.outline },
  }[tone];
  const content = (
    <>
      {icon ? <Icon name={icon} size={18} color={tones.fg} /> : null}
      <Text style={[styles.chipText, { color: tones.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  const style = [styles.chip, { backgroundColor: tones.bg, borderColor: tones.border }];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [style, pressed && { opacity: 0.8 }]}>
      {content}
    </Pressable>
  );
}

/** Checkbox whose shape morphs from rounded square to circle when checked. */
export function Checkbox({ checked }: { checked: boolean }) {
  const palette = usePalette();
  const [anim] = useState(() => new Animated.Value(checked ? 1 : 0));
  useEffect(() => {
    Animated.spring(anim, { toValue: checked ? 1 : 0, ...springs.spatialFast, useNativeDriver: false }).start();
  }, [anim, checked]);
  const radius = anim.interpolate({ inputRange: [0, 1], outputRange: [7, 12], extrapolate: 'clamp' });
  const bg = anim.interpolate({ inputRange: [0, 0.4], outputRange: [`${palette.primary}00`, palette.primary], extrapolate: 'clamp' });
  return (
    <Animated.View
      style={{
        width: 24,
        height: 24,
        borderRadius: radius,
        borderWidth: 2,
        borderColor: checked ? palette.primary : palette.onSurfaceVariant,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? <Icon name="check" size={15} color={palette.onPrimary} strokeWidth={3.2} /> : null}
    </Animated.View>
  );
}

/** M3 switch: the thumb grows and shows a check mark when on. */
export function Switch({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const palette = usePalette();
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));
  useEffect(() => {
    Animated.spring(anim, { toValue: value ? 1 : 0, ...springs.spatialFast, useNativeDriver: false }).start();
  }, [anim, value]);
  const left = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 22] });
  const size = anim.interpolate({ inputRange: [0, 1], outputRange: [16, 24] });
  const top = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 2] });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      onPress={() => onChange(!value)}
      disabled={disabled}
      hitSlop={8}
      style={{ opacity: disabled ? 0.38 : 1 }}
    >
      <View
        style={{
          width: 52,
          height: 32,
          borderRadius: 16,
          borderWidth: 2,
          borderColor: value ? palette.primary : palette.outline,
          backgroundColor: value ? palette.primary : palette.surfaceContainerHigh,
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            left,
            top,
            width: size,
            height: size,
            borderRadius: 12,
            backgroundColor: value ? palette.onPrimary : palette.outline,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {value ? <Icon name="check" size={16} color={palette.primary} strokeWidth={3} /> : null}
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** M3 Expressive connected button group: one choice out of a few, the chosen one turns round and green. */
export function ButtonGroup<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName }[];
  onChange: (v: T) => void;
}) {
  const palette = usePalette();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 2 }}>
      {options.map((o, i) => {
        const selected = o.value === value;
        const outer = shape.full;
        const inner = 8;
        const fg = selected ? palette.onPrimary : palette.onSecondaryContainer;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingHorizontal: 8,
              backgroundColor: selected ? palette.primary : palette.secondaryContainer,
              borderTopLeftRadius: selected || i === 0 ? outer : inner,
              borderBottomLeftRadius: selected || i === 0 ? outer : inner,
              borderTopRightRadius: selected || i === options.length - 1 ? outer : inner,
              borderBottomRightRadius: selected || i === options.length - 1 ? outer : inner,
              opacity: pressed ? 0.88 : 1,
            })}
          >
            {o.icon ? <Icon name={selected ? 'check' : o.icon} size={18} color={fg} strokeWidth={selected ? 2.6 : 2} /> : null}
            <Text style={{ fontFamily: font.semibold, fontSize: 15, color: fg }} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One row of a settings list: icon, title, optional hint, something on the right. */
export function SettingsRow({
  icon,
  title,
  hint,
  index,
  count,
  onPress,
  trailing,
}: {
  icon: IconName;
  title: string;
  hint?: string;
  index: number;
  count: number;
  onPress?: () => void;
  trailing?: ReactNode;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        groupRow(palette, index, count),
        { minHeight: 72, paddingVertical: 14, paddingLeft: 16, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 16 },
        pressed && { backgroundColor: palette.surfaceContainerHigh },
      ]}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: palette.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={22} color={palette.onSecondaryContainer} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.item, { fontFamily: font.semibold, color: palette.onSurface }]}>{title}</Text>
        {hint ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>{hint}</Text> : null}
      </View>
      {trailing ?? (onPress ? <Icon name="chevron" size={22} color={palette.onSurfaceVariant} /> : null)}
    </Pressable>
  );
}

// ---------- Expressive shapes ----------

function avatarStyles(palette: Palette) {
  return [
  { d: shapes.clover, bg: palette.primaryContainer, fg: palette.onPrimaryContainer },
  { d: shapes.cookie, bg: palette.tertiaryContainer, fg: palette.onTertiaryContainer },
  { d: null, bg: palette.infoContainer, fg: palette.onInfoContainer },
  { d: shapes.flower, bg: palette.secondaryContainer, fg: palette.onSecondaryContainer },
  ];
}

/** Member avatar: initial inside an M3 Expressive shape. */
export function Avatar({ name, index, size = 36, ring }: { name: string; index: number; size?: number; ring?: string }) {
  const palette = usePalette();
  ring ??= palette.surfaceContainer;
  const all = avatarStyles(palette);
  const s = all[index % all.length];
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {s.d ? <Path d={s.d} fill={s.bg} stroke={ring} strokeWidth={6} /> : <Circle cx={50} cy={50} r={47} fill={s.bg} stroke={ring} strokeWidth={6} />}
      <SvgText x={50} y={63} textAnchor="middle" fontSize={38} fontFamily={font.bold} fill={s.fg}>
        {initial}
      </SvgText>
    </Svg>
  );
}

/** App mark: the cookie shape with an S. */
export function BrandMark({ size = 72 }: { size?: number }) {
  const palette = usePalette();
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Späpp">
      <Path d={shapes.cookie} fill={palette.primary} />
      <SvgText x={50} y={66} textAnchor="middle" fontSize={46} fontFamily={font.extrabold} fill={palette.onPrimary}>
        S
      </SvgText>
    </Svg>
  );
}

/** M3 Expressive wavy progress indicator. */
export function WavyProgress({ value, width = 220 }: { value: number; width?: number }) {
  const palette = usePalette();
  const v = Math.max(0, Math.min(1, value));
  const end = Math.max(6, Math.round(v * width));
  let d = 'M2 7';
  for (let x = 2; x <= end; x += 2) d += ` L${x} ${(7 + 3.5 * Math.sin(x / 5)).toFixed(1)}`;
  return (
    <Svg width={width} height={14} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}>
      {v > 0 ? <Path d={d} fill="none" stroke={palette.primary} strokeWidth={4} strokeLinecap="round" /> : null}
      {end + 10 < width ? <Path d={`M${v > 0 ? end + 10 : 2} 7 L${width - 2} 7`} stroke={palette.outlineVariant} strokeWidth={4} strokeLinecap="round" /> : null}
    </Svg>
  );
}

// ---------- Layout ----------

/** Screen header: navigation button, actions on the right, big expressive title below. */
export function ScreenHeader({
  title,
  subtitle,
  nav,
  onNav,
  actions,
  children,
}: {
  title?: string;
  subtitle?: string;
  nav?: 'back' | 'close';
  onNav?: () => void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 8 }}>
      <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: 8, minHeight: 48 }]}>
        {nav && onNav ? <IconButton icon={nav} label={nav === 'back' ? 'Zurück' : 'Schließen'} onPress={onNav} /> : <View />}
        <View style={[styles.row, { gap: 4 }]}>{actions}</View>
      </View>
      {title ? (
        <View style={{ paddingHorizontal: 24, paddingTop: 4, gap: 4 }}>
          <Text style={styles.display} accessibilityRole="header" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text style={[type.body, { color: palette.onSurfaceVariant }]}>{subtitle}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** One row of a grouped (segmented) list. */
export function groupRow(palette: Palette, index: number, count: number, done = false): ViewStyle {
  return {
    ...segmentRadius(index, count),
    backgroundColor: done ? palette.surfaceDone : palette.surfaceContainerLowest,
    marginTop: index === 0 ? 0 : shape.groupGap,
  };
}

function makeStyles(palette: Palette) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.surfaceContainer },
  content: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: palette.surfaceContainerLowest, borderRadius: shape.card, padding: 20, gap: 12 },
  display: { ...type.display, color: palette.onSurface },
  title: { ...type.title, color: palette.onSurface },
  h2: { ...type.label, color: palette.onSurface, fontSize: 17, lineHeight: 22 },
  section: { ...type.label, color: palette.onSurfaceVariant, marginTop: 20, marginBottom: 8, marginHorizontal: 8 },
  muted: { ...type.body, color: palette.onSurfaceVariant },
  label: { ...type.label, fontSize: 14, color: palette.onSurfaceVariant, marginLeft: 4 },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: shape.field,
    paddingHorizontal: 16,
    minHeight: 56,
  },
  input: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 17,
    color: palette.onSurface,
    paddingVertical: 14,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  button: { borderRadius: shape.full, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  buttonText: { fontFamily: font.semibold },
  primary: { backgroundColor: palette.primary },
  secondary: { backgroundColor: palette.secondaryContainer },
  danger: { backgroundColor: palette.errorContainer },
  primaryText: { color: palette.onPrimary, fontFamily: font.semibold, fontSize: 16 },
  secondaryText: { color: palette.onSecondaryContainer, fontFamily: font.semibold, fontSize: 16 },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  fab: { height: 64, borderRadius: shape.fab, paddingLeft: 18, paddingRight: 22, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 3, shadowColor: palette.shadow, shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  fabText: { fontFamily: font.bold, fontSize: 17 },
  floatingOuter: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 16, alignItems: 'center' },
  floatingWrap: { width: '100%', maxWidth: 608, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  toolbar: { height: 64, borderRadius: 32, paddingHorizontal: 8, backgroundColor: palette.toolbar, flexDirection: 'row', alignItems: 'center', gap: 4, elevation: 3, shadowColor: palette.shadow, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  error: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.errorContainer, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  chip: { height: 36, borderRadius: 18, paddingLeft: 10, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderWidth: 1, maxWidth: '100%' },
  chipText: { fontFamily: font.medium, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
}

export type Styles = ReturnType<typeof makeStyles>;
const stylesCache = new WeakMap<Palette, Styles>();

/** Shared screen styles in the current colours. */
export function useStyles(): Styles {
  const palette = usePalette();
  let styles = stylesCache.get(palette);
  if (!styles) {
    styles = makeStyles(palette);
    stylesCache.set(palette, styles);
  }
  return styles;
}
