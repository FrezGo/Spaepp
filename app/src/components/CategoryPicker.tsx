import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { CATEGORIES, OTHER } from '@/lib/categories';
import type { Item } from '@/lib/types';
import { IconButton, shape, type, usePalette } from '@/lib/ui';

/**
 * Bottom Sheet zum Ändern der Kategorie eines Artikels.
 * Die Wahl merkt sich der Server für dieses Produkt, beim nächsten Mal landet es direkt dort.
 */
export function CategoryPicker({
  item,
  onPick,
  onClose,
}: {
  item: Item | null;
  onPick: (category: string | null) => void;
  onClose: () => void;
}) {
  const palette = usePalette();
  const current = item?.category ?? null;
  const options: { label: string; value: string | null }[] = [
    ...CATEGORIES.map((c) => ({ label: c, value: c })),
    { label: OTHER, value: null },
  ];
  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Schließen" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.32)' }} />
      <View
        style={{
          backgroundColor: palette.surfaceContainer,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingTop: 8,
          paddingBottom: 24,
          maxHeight: '75%',
          width: '100%',
          maxWidth: 640,
          alignSelf: 'center',
        }}
      >
        <View style={{ alignSelf: 'center', width: 32, height: 4, borderRadius: 2, backgroundColor: palette.outline, marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={[type.label, { color: palette.onSurfaceVariant }]}>Kategorie für</Text>
            <Text style={[type.title, { color: palette.onSurface, fontSize: 22, lineHeight: 28 }]} numberOfLines={1}>
              {item?.name}
            </Text>
          </View>
          <IconButton icon="close" label="Schließen" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 24, paddingTop: 16 }}>
          {options.map((o) => {
            const selected = o.value === current;
            return (
              <Pressable
                key={o.label}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => onPick(o.value)}
                style={({ pressed }) => ({
                  minHeight: 40,
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                  borderRadius: selected ? shape.groupInner * 2 : 20,
                  backgroundColor: selected ? palette.primary : pressed ? palette.secondaryContainer : palette.surfaceContainerLowest,
                })}
              >
                <Text style={[type.label, { fontSize: 15, color: selected ? palette.onPrimary : palette.onSurface }]}>{o.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={[type.hint, { color: palette.onSurfaceVariant, paddingHorizontal: 24 }]}>
          Späpp merkt sich das für dieses Produkt.
        </Text>
      </View>
    </Modal>
  );
}
