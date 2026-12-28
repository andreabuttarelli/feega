import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppCategory, NOT_SIGNED_IN_APPS, connectUrl, connectedFirst, filterApps, listApps, startConnect, type AppRow, type AppsList } from '../src/apps';
import { useApp } from '../src/app-state';
import { TAP, color, face, radius, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { SearchField } from '../src/ui/kit/Inputs';
import { Screen } from '../src/ui/kit/Screen';
import { EmptyState } from '../src/ui/kit/States';

const LOGO = 36;
const CATEGORIES = Object.values(AppCategory);

const message = (error: unknown): string => String((error as Error)?.message ?? error);

export default function Apps() {
  const { api } = useApp();
  const router = useRouter();
  const [list, setList] = useState<AppsList | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(AppCategory.All);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await listApps(api()));
      setNote(null);
    } catch (error) {
      setNote(message(error));
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  const shown = useMemo(() => connectedFirst(filterApps(list?.toolkits ?? [], search, category)), [list, search, category]);

  async function connect(app: AppRow) {
    const current = api();
    if (!current || !list?.canManage || app.connected) {
      return;
    }
    setBusy(app.slug);
    try {
      const url = connectUrl(await startConnect(current, app.slug));
      url && (await WebBrowser.openBrowserAsync(url));
      await load();
    } catch (error) {
      setNote(message(error));
    } finally {
      setBusy(null);
    }
  }

  if (note === NOT_SIGNED_IN_APPS) {
    return (
      <Screen title="Connect apps">
        <EmptyState title="Sign in to connect apps" action={{ label: 'Sign in', onPress: () => router.push('/login') }} />
      </Screen>
    );
  }

  return (
    <Screen title="Connect apps">
      <View style={styles.tools}>
        <SearchField value={search} onChange={setSearch} placeholder="Search apps" />
        <View style={styles.chips}>
          {CATEGORIES.map((one) => (
            <Pressable key={one} style={[styles.chip, category === one && styles.chipOn]} onPress={() => setCategory(one)} accessibilityRole="button" accessibilityState={{ selected: category === one }}>
              <Text style={[styles.chipText, category === one && styles.chipTextOn]}>{one}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {note ? <EmptyState title="Could not load apps" note={note} action={{ label: 'Try again', onPress: () => void load() }} /> : null}
      {list && !list.canManage ? <Text style={styles.hint}>Only team owners and admins can connect apps.</Text> : null}
      {shown.map((app) => (
        <Pressable key={app.slug} style={styles.row} onPress={() => void connect(app)} accessibilityRole="button" accessibilityLabel={`${app.name}, ${app.connected ? 'connected' : 'not connected'}`}>
          {app.logo ? <Image source={{ uri: app.logo }} style={styles.logo} /> : <View style={styles.logo} />}
          <View style={styles.text}>
            <Text style={styles.name}>{app.name}</Text>
            <Text style={styles.about} numberOfLines={1}>{app.description}</Text>
          </View>
          {app.connected ? <Text style={styles.on}>Connected</Text> : <Button label={busy === app.slug ? '...' : 'Connect'} look={ButtonLook.Primary} onPress={() => void connect(app)} />}
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tools: { gap: space.s3, marginBottom: space.s3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  chip: { minHeight: 32, paddingHorizontal: space.s3, justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card },
  chipOn: { backgroundColor: color.feego },
  chipText: { ...type.small, color: color.text2, textTransform: 'capitalize' },
  chipTextOn: { color: color.primaryInk },
  hint: { ...type.small, color: color.text3, marginBottom: space.s2 },
  row: { minHeight: TAP + space.s4, flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingVertical: space.s2 },
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg, backgroundColor: color.tile },
  text: { flex: 1, minWidth: 0 },
  name: { ...type.body, color: color.bright },
  about: { ...type.small, color: color.text3 },
  on: { ...type.small, fontFamily: face.strong, color: color.text2 }
});
