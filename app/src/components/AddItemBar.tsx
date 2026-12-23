import { useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';
import { IconButton, NO_DEVICE_SUGGESTIONS, font, usePalette, shape } from '@/lib/ui';

/**
 * Pill-shaped input to add an item (name + optional quantity).
 * `renderBelow` gets the current text, e.g. to show autocomplete suggestions under the field.
 * A picked suggestion keeps a quantity the user already typed.
 * `onScan` shows a barcode button that opens the scanner.
 */
export function AddItemBar({
  onAdd,
  renderBelow,
  onScan,
}: {
  onAdd: (name: string, quantity: string | null) => void | Promise<void>;
  renderBelow?: (query: string, pick: (name: string, quantity: string | null) => void) => ReactNode;
  onScan?: () => void;
}) {
  const palette = usePalette();
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');

  const submit = async (n = name, q: string | null = qty.trim() || null) => {
    if (!n.trim()) return;
    await onAdd(n.trim(), q);
    setName('');
    setQty('');
  };

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: palette.surfaceContainerLowest,
          borderRadius: shape.full,
          paddingLeft: 22,
          paddingRight: 6,
          minHeight: 60,
          gap: 8,
        }}
      >
        <TextInput
          accessibilityLabel="Artikel"
          placeholder="Artikel hinzufügen"
          placeholderTextColor={palette.onSurfaceVariant}
          value={name}
          onChangeText={setName}
          onSubmitEditing={() => submit()}
          returnKeyType="done"
          {...NO_DEVICE_SUGGESTIONS}
          style={{ flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 17, color: palette.onSurface, paddingVertical: 14, outlineStyle: 'none' } as object}
        />
        <TextInput
          accessibilityLabel="Menge"
          placeholder="Menge"
          placeholderTextColor={palette.onSurfaceVariant}
          value={qty}
          onChangeText={setQty}
          onSubmitEditing={() => submit()}
          style={{ width: 76, fontFamily: font.regular, fontSize: 15, color: palette.onSurface, backgroundColor: palette.surfaceContainer, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, outlineStyle: 'none' } as object}
        />
        {onScan && !name ? <IconButton icon="barcode" label="Strichcode scannen" onPress={onScan} /> : null}
        <IconButton icon="plus" label="Hinzufügen" variant="filled" onPress={() => submit()} />
      </View>
      {renderBelow?.(name, (n, q) => void submit(n, qty.trim() || q))}
    </View>
  );
}
