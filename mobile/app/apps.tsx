import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppCategory, Mine, NOT_SIGNED_IN_APPS, connectUrl, connectedCount, sectionsOf, startConnect, listApps, type AppRow, type AppsList } from '../src/apps';
import { useApp } from '../src/app-state';
import { listInset } from '../src/state/float-bar';
import { TAP, color, radius, space, type } from '../src/theme';
import { AppRowItem, Offer } from '../src/ui/AppRowItem';
import { FloatingBar } from '../src/ui/FloatingBar';
import { EdgeFade, SideFade } from '../src/ui/kit/EdgeFade';
import { Banner, EmptyState } from '../src/ui/kit/States';
import { useRoom } from '../src/ui/use-room';

const CATEGORIES = Object.values(AppCategory);
const ROUND = 40;
const SKELETONS = [0, 1, 2, 3, 4];

const message = (error: unknown): string => String((error as Error)?.message ?? error);

function Skeleton() {
  return (
    <View>
      {SKELETONS.map((one) => (
        <View key={one} style={styles.skeleton}>
          <View style={styles.ghostLogo} />
          <View style={styles.ghostText}>
            <View style={styles.ghostLine} />
            <View style={[styles.ghostLine, styles.ghostShort]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function Apps() {
  const { api } = useApp();
  const router = useRouter();
  const room = useRoom();
  const { top } = useSafeAreaInsets();
  const [list, setList] = useState<AppsList | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(AppCategory.All);
  const [asked, setAsked] = useState(Mine.All);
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

  const toolkits = list?.toolkits ?? [];
  const count = connectedCount(toolkits);
  const mine = count > 0 ? asked : Mine.All;
  const sections = useMemo(() => sectionsOf(toolkits, { search, category, mine }), [toolkits, search, category, mine]);
  const offer = list?.canManage ? Offer.Connect : Offer.Nothing;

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

  const header = (
    <View style={[styles.head, { paddingTop: top + space.s4 }]}>
      <Pressable style={styles.round} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close">
        <X size={20} color={color.bright} strokeWidth={2} />
      </Pressable>
      <Text style={styles.title} numberOfLines={1}>Connect apps</Text>
      <View style={styles.balance}>
        {count > 0 ? (
          <Pressable style={[styles.count, mine === Mine.Connected && styles.countOn]} hitSlop={space.s1} onPress={() => setAsked(mine === Mine.All ? Mine.Connected : Mine.All)} accessibilityRole="button" accessibilityState={{ selected: mine === Mine.Connected }} accessibilityLabel={`Connected apps: ${count}`}>
            <Text style={[styles.countText, mine === Mine.Connected && styles.countTextOn]}>Connected: {count}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const chips = (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
        {CATEGORIES.map((one) => (
          <Pressable key={one} style={[styles.chip, category === one && styles.chipOn]} onPress={() => setCategory(one)} accessibilityRole="button" accessibilityState={{ selected: category === one }}>
            <Text style={[styles.chipText, category === one && styles.chipTextOn]}>{one}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <SideFade />
    </View>
  );

  if (note === NOT_SIGNED_IN_APPS) {
    return (
      <View style={styles.root}>
        {header}
        <EmptyState title="Sign in to connect apps" action={{ label: 'Sign in', onPress: () => router.push('/login') }} />
      </View>
    );
  }

  const body = !list && !note ? <Skeleton /> : null;
  const failed = note ? <EmptyState title="Could not load apps" note={note} action={{ label: 'Try again', onPress: () => void load() }} /> : null;
  const nothing = search.trim() === '' ? 'No apps in this group yet.' : `No app matches "${search.trim()}".`;
  const none = list && sections.length === 0 ? <Text style={styles.none}>{nothing}</Text> : null;

  return (
    <View style={styles.root}>
      {header}
      {chips}
      {list && !list.canManage ? (
        <View style={styles.banner}>
          <Banner text={`Only owners and admins of ${list.team} can connect apps. Ask one of them.`} />
        </View>
      ) : null}
      {failed ?? body ?? (
        <SectionList
          style={styles.fill}
          sections={sections.map((one) => ({ ...one, data: one.rows }))}
          keyExtractor={(app) => app.slug}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.list, { paddingBottom: listInset(room) }]}
          ListEmptyComponent={none ?? undefined}
          renderSectionHeader={({ section }) => (section.title ? <Text style={styles.section}>{section.title}</Text> : null)}
          renderItem={({ item }) => <AppRowItem app={item} offer={offer} busy={busy === item.slug} onConnect={() => void connect(item)} />}
        />
      )}
      <EdgeFade />
      <FloatingBar value={search} onChange={setSearch} placeholder="Search apps" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel },
  fill: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  round: { width: ROUND, height: ROUND, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.tile },
  title: { ...type.body, color: color.bright, textAlign: 'center' },
  balance: { minWidth: ROUND, alignItems: 'flex-end' },
  count: { height: ROUND, paddingHorizontal: space.s4, justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.tile },
  countOn: { backgroundColor: color.feego },
  countText: { ...type.label, color: color.bright },
  countTextOn: { color: color.primaryInk },
  chips: { gap: space.s2, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  chip: { minHeight: TAP - space.s2, paddingHorizontal: space.s4, justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.tile },
  chipOn: { backgroundColor: color.feego },
  chipText: { ...type.label, color: color.text, textTransform: 'capitalize' },
  chipTextOn: { color: color.primaryInk },
  banner: { paddingHorizontal: space.gutter, paddingBottom: space.s3 },
  list: { paddingHorizontal: space.gutter, flexGrow: 1 },
  section: { ...type.title, paddingTop: space.s4, paddingBottom: space.s1 },
  none: { ...type.body, color: color.text3, textAlign: 'center', padding: space.s8 },
  skeleton: { flexDirection: 'row', alignItems: 'center', gap: space.s4, minHeight: TAP + space.s8, paddingHorizontal: space.gutter },
  ghostLogo: { width: 40, height: 40, borderRadius: radius.lg, backgroundColor: color.card },
  ghostText: { flex: 1, gap: space.s2 },
  ghostLine: { height: space.s3, borderRadius: radius.full, backgroundColor: color.card },
  ghostShort: { width: '60%' }
});
