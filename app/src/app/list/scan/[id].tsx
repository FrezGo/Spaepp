import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useSession } from '@/lib/session';
import { lookupOpenFactsDirect } from '@/lib/openfacts';
import type { BarcodeProduct } from '@/lib/types';
import { Button, Chip, ErrorText, Field, Icon, IconButton, NO_DEVICE_SUGGESTIONS, shape, usePalette, type } from '@/lib/ui';

/** Strichcodes auf Lebensmittel- und Drogerieverpackungen. QR-Codes gehören nicht dazu. */
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'] as const;

const SOURCE_LABEL: Record<BarcodeProduct['source'], string> = {
  prices: 'Preis-Datenbank',
  openfoodfacts: 'Open Food Facts',
  openbeautyfacts: 'Open Beauty Facts',
  openproductsfacts: 'Open Products Facts',
};

type Phase =
  | { kind: 'scanning' }
  | { kind: 'loading'; code: string }
  | { kind: 'found'; code: string; product: BarcodeProduct }
  | { kind: 'unknown'; code: string }
  | { kind: 'error'; code: string; message: string };

/**
 * Packung scannen → Produkt nachschlagen → auf die Liste.
 * Die Kamera läuft weiter, damit man mehrere Packungen hintereinander scannen kann.
 */
export default function ScanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { api } = useSession();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>({ kind: 'scanning' });
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [manual, setManual] = useState('');
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const [torch, setTorch] = useState(false);
  // Derselbe Code bleibt meist ein paar Sekunden im Bild: nicht sofort nochmal auslösen.
  const last = useRef<{ code: string; at: number } | null>(null);
  const busy = phase.kind !== 'scanning';

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/list/[id]', params: { id } }));

  async function lookup(raw: string) {
    const code = raw.replace(/\D/g, '');
    if (!code) return;
    setPhase({ kind: 'loading', code });
    // 1. Server fragen (prices.db + Open Food Facts). 2. Findet der nichts oder ist er nicht
    // erreichbar, fragt die App Open Food Facts selbst – sonst wirkt jedes Produkt „unbekannt“.
    let serverCode = code;
    let product: BarcodeProduct | null = null;
    let serverError: Error | null = null;
    try {
      const r = await api.barcode(code);
      serverCode = r.code || code;
      product = r.product ?? null;
    } catch (e) {
      serverError = e as Error;
    }
    if (!product) {
      try {
        product = await lookupOpenFactsDirect(serverCode);
      } catch {
        if (serverError) {
          setPhase({ kind: 'error', code, message: serverError.message });
          return;
        }
      }
    }
    if (product) {
      setName(product.name);
      setQty('');
      setPhase({ kind: 'found', code: serverCode, product });
    } else {
      setName('');
      setQty('');
      setPhase({ kind: 'unknown', code: serverCode });
    }
  }

  function onScanned(result: BarcodeScanningResult) {
    if (busy) return;
    const code = result.data;
    const now = Date.now();
    if (last.current && last.current.code === code && now - last.current.at < 4000) return;
    last.current = { code, at: now };
    void lookup(code);
  }

  function resume() {
    last.current = last.current ? { ...last.current, at: Date.now() } : null;
    setPhase({ kind: 'scanning' });
  }

  async function addToList() {
    const n = name.trim();
    if (!n) return;
    setAdding(true);
    try {
      // Die Liste bekommt den Artikel per Live-Sync, auch auf den anderen Handys.
      await api.addItem(id, n, qty.trim() || null);
      setAdded((prev) => [n, ...prev]);
      setManual('');
      resume();
    } catch (e) {
      setPhase({ kind: 'error', code: 'code' in phase ? phase.code : '', message: (e as Error).message });
    } finally {
      setAdding(false);
    }
  }

  const cameraReady = permission?.granted;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {cameraReady ? (
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
          onBarcodeScanned={busy ? undefined : onScanned}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
          <Icon name="barcode" size={56} color="#fff" strokeWidth={1.6} />
          {permission === null ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={[type.body, { color: '#fff', textAlign: 'center' }]}>
                {Platform.OS === 'web'
                  ? 'Erlaube den Kamerazugriff im Browser, um Strichcodes zu scannen. Du kannst die Nummer unten auch eintippen.'
                  : 'Späpp braucht die Kamera, um Strichcodes zu scannen.'}
              </Text>
              {permission.canAskAgain ? (
                <Button title="Kamera erlauben" icon="check" onPress={() => void requestPermission()} />
              ) : Platform.OS !== 'web' ? (
                <Button title="Einstellungen öffnen" icon="gear" variant="tonal" onPress={() => void Linking.openSettings()} />
              ) : null}
            </>
          )}
        </View>
      )}

      {/* Sucher-Rahmen */}
      {cameraReady && !busy ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 260, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: '78%', maxWidth: 360, aspectRatio: 1.7, borderRadius: shape.card, borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' }} />
          <Text style={[type.label, { color: '#fff', marginTop: 16, textShadowColor: '#000', textShadowRadius: 6 }]}>Strichcode in den Rahmen halten</Text>
        </View>
      ) : null}

      {/* Kopfleiste über dem Kamerabild */}
      <View style={{ position: 'absolute', top: insets.top + 8, left: 8, right: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 24 }}>
          <IconButton icon="close" label="Schließen" color="#fff" onPress={close} />
        </View>
        {added.length > 0 ? (
          <View style={{ backgroundColor: palette.primaryContainer, borderRadius: shape.full, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon name="check" size={18} color={palette.onPrimaryContainer} />
            <Text style={[type.label, { color: palette.onPrimaryContainer }]}>
              {added.length === 1 ? '1 Artikel hinzugefügt' : `${added.length} Artikel hinzugefügt`}
            </Text>
          </View>
        ) : null}
        {cameraReady && Platform.OS !== 'web' ? (
          <View style={{ backgroundColor: torch ? palette.tertiaryContainer : 'rgba(0,0,0,0.45)', borderRadius: 24 }}>
            <IconButton icon="sun" label={torch ? 'Licht aus' : 'Licht an'} color={torch ? palette.onTertiaryContainer : '#fff'} onPress={() => setTorch((t) => !t)} />
          </View>
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>

      {/* Unteres Blatt: Ergebnis oder Nummer eintippen */}
      <KeyboardAvoidingView behavior="padding" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 520 }}
          contentContainerStyle={{
            backgroundColor: palette.surfaceContainer,
            borderTopLeftRadius: shape.card,
            borderTopRightRadius: shape.card,
            padding: 20,
            paddingBottom: insets.bottom + 20,
            gap: 14,
          }}
        >
          {phase.kind === 'scanning' ? (
            <>
              {added[0] ? (
                <Text style={[type.body, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
                  Zuletzt: <Text style={{ color: palette.onSurface, fontFamily: type.label.fontFamily }}>{added[0]}</Text>
                </Text>
              ) : null}
              <Field
                label="Oder Nummer eintippen"
                icon="barcode"
                placeholder="z. B. 4006040012344"
                keyboardType="number-pad"
                value={manual}
                onChangeText={setManual}
                onSubmitEditing={() => void lookup(manual)}
                returnKeyType="search"
               
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Suchen" icon="search" variant="tonal" disabled={!manual.replace(/\D/g, '')} onPress={() => void lookup(manual)} style={{ flex: 1 }} />
                <Button title="Fertig" variant="primary" onPress={close} style={{ flex: 1 }} />
              </View>
            </>
          ) : null}

          {phase.kind === 'loading' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
              <ActivityIndicator color={palette.primary} />
              <Text style={[type.body, { color: palette.onSurface }]}>Suche Produkt zu {phase.code} …</Text>
            </View>
          ) : null}

          {phase.kind === 'found' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                {phase.product.imageUrl ? (
                  <Image
                    source={{ uri: phase.product.imageUrl }}
                    accessibilityIgnoresInvertColors
                    style={{ width: 72, height: 72, borderRadius: 16, backgroundColor: '#fff' }}
                    resizeMode="contain"
                  />
                ) : (
                  <View style={{ width: 72, height: 72, borderRadius: 16, backgroundColor: palette.secondaryContainer, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="barcode" size={32} color={palette.onSecondaryContainer} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[type.item, { color: palette.onSurface }]} numberOfLines={2}>
                    {phase.product.name}
                  </Text>
                  <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
                    {[phase.product.size, phase.code].filter(Boolean).join(' · ')}
                  </Text>
                </View>
              </View>
              <Chip label={SOURCE_LABEL[phase.product.source]} icon="info" tone="outline" />
              <ItemFields name={name} qty={qty} setName={setName} setQty={setQty} onSubmit={addToList} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Überspringen" variant="text" onPress={resume} style={{ flex: 1 }} />
                <Button title="Auf die Liste" icon="plus" loading={adding} disabled={!name.trim()} onPress={() => void addToList()} style={{ flex: 1.3 }} />
              </View>
            </>
          ) : null}

          {phase.kind === 'unknown' ? (
            <>
              <Text style={[type.label, { color: palette.onSurface }]}>Produkt {phase.code} ist noch nicht bekannt</Text>
              <Text style={[type.body, { color: palette.onSurfaceVariant }]}>Schreib einfach dazu, was es ist. Dann kommt es so auf die Liste.</Text>
              <ItemFields name={name} qty={qty} setName={setName} setQty={setQty} onSubmit={addToList} autoFocus />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Überspringen" variant="text" onPress={resume} style={{ flex: 1 }} />
                <Button title="Auf die Liste" icon="plus" loading={adding} disabled={!name.trim()} onPress={() => void addToList()} style={{ flex: 1.3 }} />
              </View>
            </>
          ) : null}

          {phase.kind === 'error' ? (
            <>
              <ErrorText>{phase.message}</ErrorText>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="Überspringen" variant="text" onPress={resume} style={{ flex: 1 }} />
                {phase.code ? <Button title="Nochmal" icon="refresh" variant="tonal" onPress={() => void lookup(phase.code)} style={{ flex: 1 }} /> : null}
              </View>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function ItemFields({
  name,
  qty,
  setName,
  setQty,
  onSubmit,
  autoFocus,
}: {
  name: string;
  qty: string;
  setName: (v: string) => void;
  setQty: (v: string) => void;
  onSubmit: () => void;
  autoFocus?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
      <View style={{ flex: 1 }}>
        <Field label="Name auf der Liste" value={name} onChangeText={setName} onSubmitEditing={onSubmit} autoFocus={autoFocus} placeholder="z. B. Haferflocken" {...NO_DEVICE_SUGGESTIONS} />
      </View>
      <View style={{ width: 96 }}>
        <Field label="Menge" value={qty} onChangeText={setQty} onSubmitEditing={onSubmit} placeholder="1" />
      </View>
    </View>
  );
}
