import { router } from 'expo-router';
import { Ellipsis, FileCode, FileText, Folder, GitCompare, Globe, Layers, PanelTop, Plus, RotateCcw, X, type LucideIcon } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SHELL_TOKENS } from '../../../packages/desktop-ui/src/shell';
import { fittedTabs } from '../../../packages/desktop-ui/src/tabs';
import { useApp } from '../app-state';
import { Reach, editorFor } from '../state/editor-link';
import { ViewTabKind, type ViewTab } from '../state/view-tabs';
import { face, font, radius, space } from '../theme';
import { AccountPill } from './AccountPill';
import { useDeck } from './DeckProvider';
import { useViewTabs } from './ViewTabsProvider';

const TAB_ICON: Record<ViewTabKind, LucideIcon> = {
  [ViewTabKind.Page]: Globe,
  [ViewTabKind.Proposal]: GitCompare,
  [ViewTabKind.File]: FileCode,
  [ViewTabKind.Artifact]: FileText,
  [ViewTabKind.Swipes]: Layers,
  [ViewTabKind.Projects]: Folder
};

const ICON_SIZE = 15;
const CLOSE_SIZE = 13;
const TAB_MAX_WIDTH = 200;
const TAB_MIN_WIDTH = 92;
const COMPACT_TAB = 44;
const DEFAULT_TAB_WIDTH = 140;
const CONTROLS_ROOM = 108;
const MENU_WIDTH = 280;
const HIT = 8;

enum MenuMode {
  None = 'none',
  Add = 'add',
  Overflow = 'overflow'
}

export function ViewTabsBar() {
  const { openChat, linked } = useApp();
  const { waiting } = useDeck();
  const { state, chatViews, open, openKind, select, close, reopen } = useViewTabs();
  const [menu, setMenu] = useState<MenuMode>(MenuMode.None);
  const [barWidth, setBarWidth] = useState(0);
  const [widths, setWidths] = useState<Record<string, number>>({});

  const editorLink = openChat ? editorFor(openChat, linked) : { reach: Reach.Unknown as const };

  const fit = useMemo(() => {
    const room = Math.max(0, barWidth - CONTROLS_ROOM);
    if (room === 0 || state.tabs.length === 0) {
      return { small: [] as string[], rest: [] as string[] };
    }

    const sized = state.tabs.map((tab) => ({ id: tab.id, width: widths[tab.id] ?? DEFAULT_TAB_WIDTH }));

    return fittedTabs(sized, state.active ?? '', room);
  }, [barWidth, state.tabs, state.active, widths]);

  const shownTabs = state.tabs.filter((tab) => !fit.rest.includes(tab.id));
  const restTabs = state.tabs.filter((tab) => fit.rest.includes(tab.id));

  const recordWidth = (id: string, measured: number) => {
    if (measured <= COMPACT_TAB) {
      return;
    }

    setWidths((current) => (current[id] === measured ? current : { ...current, [id]: measured }));
  };

  const pickTab = (tab: ViewTab) => {
    open(tab);
    setMenu(MenuMode.None);
  };

  const openEditor = () => {
    setMenu(MenuMode.None);
    if (editorLink.reach !== Reach.Ready || !openChat) {
      return;
    }

    router.push({ pathname: '/editor', params: { host: editorLink.host, chat: openChat } });
  };

  return (
    <View style={styles.bar} accessibilityRole="tablist" onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={styles.scroll}>
        {shownTabs.map((tab) => {
          const active = tab.id === state.active;
          const compact = fit.small.includes(tab.id);
          const Icon = TAB_ICON[tab.kind];

          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.title}
              onLayout={(event) => !compact && recordWidth(tab.id, Math.round(event.nativeEvent.layout.width))}
              onPress={() => select(tab.id)}
              style={({ pressed }) => [styles.tab, compact && styles.tabCompact, active && styles.tabOn, pressed && styles.tabPressed]}
            >
              <Icon size={ICON_SIZE} color={active ? SHELL_TOKENS.text : SHELL_TOKENS.text2} />
              {compact ? null : (
                <Text style={[styles.name, active && styles.nameOn]} numberOfLines={1}>
                  {tab.title}
                </Text>
              )}
              {compact ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Close ${tab.title}`}
                  hitSlop={HIT}
                  onPress={(event) => (event.stopPropagation(), close(tab.id))}
                  style={styles.close}
                >
                  <X size={CLOSE_SIZE} color={SHELL_TOKENS.text3} />
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {restTabs.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More open views"
          onPress={() => setMenu(menu === MenuMode.Overflow ? MenuMode.None : MenuMode.Overflow)}
          style={({ pressed }) => [styles.round, pressed && styles.tabPressed]}
        >
          <Ellipsis size={SHELL_TOKENS.icon} color={SHELL_TOKENS.text2} />
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open a view"
        onPress={() => setMenu(menu === MenuMode.Add ? MenuMode.None : MenuMode.Add)}
        style={({ pressed }) => [styles.round, pressed && styles.tabPressed]}
      >
        <Plus size={SHELL_TOKENS.icon} color={SHELL_TOKENS.text2} />
      </Pressable>

      <View style={styles.account}>
        <AccountPill />
      </View>

      <Modal transparent animationType="fade" visible={menu !== MenuMode.None} onRequestClose={() => setMenu(MenuMode.None)}>
        <Pressable style={styles.scrim} onPress={() => setMenu(MenuMode.None)}>
          <View style={styles.menu}>
            {menu === MenuMode.Overflow ? (
              restTabs.map((tab) => {
                const Icon = TAB_ICON[tab.kind];

                return (
                  <Pressable key={tab.id} accessibilityRole="button" onPress={() => (select(tab.id), setMenu(MenuMode.None))} style={({ pressed }) => [styles.menuRow, pressed && styles.menuHover]}>
                    <Icon size={ICON_SIZE} color={SHELL_TOKENS.text2} />
                    <Text style={styles.menuLabel} numberOfLines={1}>{tab.title}</Text>
                  </Pressable>
                );
              })
            ) : (
              <>
                <Pressable accessibilityRole="button" onPress={() => (openKind(ViewTabKind.Projects), setMenu(MenuMode.None))} style={({ pressed }) => [styles.menuRow, pressed && styles.menuHover]}>
                  <Folder size={ICON_SIZE} color={SHELL_TOKENS.text2} />
                  <Text style={styles.menuLabel}>Projects</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => (openKind(ViewTabKind.Swipes), setMenu(MenuMode.None))} style={({ pressed }) => [styles.menuRow, pressed && styles.menuHover]}>
                  <Layers size={ICON_SIZE} color={SHELL_TOKENS.text2} />
                  <Text style={styles.menuLabel}>Swipes</Text>
                  {waiting > 0 ? <Text style={styles.menuBadge}>{waiting}</Text> : null}
                </Pressable>
                {editorLink.reach === Reach.Ready ? (
                  <Pressable accessibilityRole="button" onPress={openEditor} style={({ pressed }) => [styles.menuRow, pressed && styles.menuHover]}>
                    <PanelTop size={ICON_SIZE} color={SHELL_TOKENS.text2} />
                    <Text style={styles.menuLabel}>Live editor</Text>
                  </Pressable>
                ) : null}
                {chatViews.length > 0 ? <Text style={styles.menuSub}>From this chat</Text> : null}
                {chatViews.map((tab) => {
                  const Icon = TAB_ICON[tab.kind];

                  return (
                    <Pressable key={tab.id} accessibilityRole="button" onPress={() => pickTab(tab)} style={({ pressed }) => [styles.menuRow, pressed && styles.menuHover]}>
                      <Icon size={ICON_SIZE} color={SHELL_TOKENS.text2} />
                      <Text style={styles.menuLabel} numberOfLines={1}>{tab.title}</Text>
                    </Pressable>
                  );
                })}
                {state.closed.length > 0 ? (
                  <>
                    <Text style={styles.menuSub}>Recently closed</Text>
                    <Pressable accessibilityRole="button" onPress={() => (reopen(), setMenu(MenuMode.None))} style={({ pressed }) => [styles.menuRow, pressed && styles.menuHover]}>
                      <RotateCcw size={ICON_SIZE} color={SHELL_TOKENS.text2} />
                      <Text style={styles.menuLabel} numberOfLines={1}>{state.closed.at(-1)?.title}</Text>
                    </Pressable>
                  </>
                ) : null}
              </>
            )}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', height: SHELL_TOKENS.stripHeight, gap: space.s1, paddingHorizontal: space.s1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: space.s1 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minWidth: TAB_MIN_WIDTH, maxWidth: TAB_MAX_WIDTH, height: SHELL_TOKENS.tabHeight, paddingHorizontal: space.s3, borderRadius: SHELL_TOKENS.tabRadius },
  tabCompact: { minWidth: COMPACT_TAB, width: COMPACT_TAB, justifyContent: 'center', paddingHorizontal: 0 },
  tabOn: { backgroundColor: SHELL_TOKENS.hover },
  tabPressed: { backgroundColor: SHELL_TOKENS.card },
  name: { flexShrink: 1, color: SHELL_TOKENS.text2, fontFamily: face.body, fontSize: font.label },
  nameOn: { color: SHELL_TOKENS.text },
  close: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  round: { width: SHELL_TOKENS.tabHeight, height: SHELL_TOKENS.tabHeight, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  account: { marginLeft: 'auto' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'flex-end', justifyContent: 'flex-start', paddingTop: SHELL_TOKENS.stripHeight + space.s4, paddingRight: space.s4 },
  menu: { width: MENU_WIDTH, padding: space.s2, borderRadius: SHELL_TOKENS.paneRadius, backgroundColor: SHELL_TOKENS.card, gap: 2 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: SHELL_TOKENS.tabHeight, paddingHorizontal: space.s3, borderRadius: SHELL_TOKENS.tabRadius },
  menuHover: { backgroundColor: SHELL_TOKENS.hover },
  menuLabel: { flex: 1, color: SHELL_TOKENS.text, fontFamily: face.body, fontSize: font.body },
  menuBadge: { paddingHorizontal: space.s2, paddingVertical: 2, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.warm, color: '#ffffff', fontFamily: face.strong, fontSize: font.small, overflow: 'hidden' },
  menuSub: { paddingHorizontal: space.s3, paddingTop: space.s2, paddingBottom: space.s1, color: SHELL_TOKENS.text3, fontFamily: face.body, fontSize: font.small }
});
