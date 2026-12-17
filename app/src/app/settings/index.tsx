import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { systemColorsAvailable, type ThemeMode } from '@/lib/appearance';
import { installedBuild } from '@/lib/update';
import { ButtonGroup, ScreenHeader, SettingsRow, Switch, type, usePalette, useStyles, useTheme } from '@/lib/ui';

const MODES: { value: ThemeMode; label: string; icon: 'contrast' | 'sun' | 'moon' }[] = [
  { value: 'system', label: 'System', icon: 'contrast' },
  { value: 'light', label: 'Hell', icon: 'sun' },
  { value: 'dark', label: 'Dunkel', icon: 'moon' },
];

export default function Settings() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { settings, setMode, setSystemColors } = useTheme();
  const build = installedBuild();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 40, gap: 0 }]}>
      <View style={{ marginHorizontal: -16, marginBottom: 8 }}>
        <ScreenHeader nav="back" onNav={() => router.back()} title="Einstellungen" />
      </View>

      <Text style={styles.section}>Darstellung</Text>
      <View style={[styles.card, { gap: 16 }]}>
        <View style={{ gap: 4 }}>
          <Text style={styles.h2}>Farbmodus</Text>
          <Text style={styles.muted}>„System“ wechselt automatisch mit deinem Handy zwischen hell und dunkel.</Text>
        </View>
        <ButtonGroup value={settings.mode} options={MODES} onChange={setMode} />
      </View>
      <View style={{ height: 12 }} />
      <SettingsRow
        icon="palette"
        title="Systemfarben verwenden"
        hint={
          systemColorsAvailable
            ? 'Späpp übernimmt die Farben deines Hintergrundbilds (Material You). Angebotsgelb bleibt immer gelb.'
            : 'Gibt es ab Android 12. Hier nutzt Späpp sein eigenes Grün.'
        }
        index={0}
        count={1}
        onPress={systemColorsAvailable ? () => setSystemColors(!settings.systemColors) : undefined}
        trailing={
          <Switch
            label="Systemfarben verwenden"
            value={systemColorsAvailable && settings.systemColors}
            onChange={setSystemColors}
            disabled={!systemColorsAvailable}
          />
        }
      />

      <Text style={styles.section}>App</Text>
      <SettingsRow
        icon="refresh"
        title="App-Updates"
        hint={build !== null ? `Version ${build} · nach neuer Version suchen` : 'Nach neuer Version suchen'}
        index={0}
        count={1}
        onPress={() => router.push('/settings/updates')}
      />

      <Text style={[type.hint, { color: palette.onSurfaceVariant, textAlign: 'center', marginTop: 24 }]}>Späpp · Einkaufslisten mit Preisvergleich</Text>
    </ScrollView>
  );
}
