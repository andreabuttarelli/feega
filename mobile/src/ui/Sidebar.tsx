import { router, usePathname } from 'expo-router';
import { Folder, Inbox, MessageSquare, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { Reach } from '../account';
import { dash } from '../dashboard';
import { color, face, font, radius, space } from '../theme';
import { ChatList } from './ChatList';
import { useDeck } from './DeckProvider';
import { Mark } from './Mark';
import { ProjectSwitch, SwitchLook } from './ProjectSwitch';

export const SIDEBAR_WIDTH = 320;
const BADGE_SIZE = 20;

const NAV: { label: string; path: string; Icon: LucideIcon }[] = [
  { label: 'inbox', path: '/inbox', Icon: Inbox },
  { label: 'chats', path: '/', Icon: MessageSquare },
  { label: 'projects', path: '/projects', Icon: Folder }
];

export function SideBrand() {
  return (
    <View style={styles.brand}>
      <Mark size={dash.markSize} />
      <Text style={styles.wordmark}>feega</Text>
    </View>
  );
}

export function SideRow({ label, Icon, on = false, count = 0, onPress }: { label: string; Icon: LucideIcon; on?: boolean; count?: number; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.hover, on && styles.on]}>
      <Icon size={dash.iconSize} color={on ? dash.ink : dash.ink2} />
      <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>{label}</Text>
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function AccountRow() {
  const { account } = useApp();
  const who = account?.reach === Reach.Ok ? account.account.name : 'account';

  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.navigate('/settings')} style={({ pressed }) => [styles.account, pressed && styles.hover]}>
      <View style={styles.face}>
        <Text style={styles.initial}>{who.trim().slice(0, 1).toUpperCase()}</Text>
      </View>
      <Text style={styles.label} numberOfLines={1}>{who}</Text>
    </Pressable>
  );
}

export function Sidebar() {
  const path = usePathname();
  const { openChat, setOpenChat } = useApp();
  const { waiting } = useDeck();

  return (
    <View style={styles.side}>
      <SideBrand />
      <View style={styles.team}>
        <ProjectSwitch look={SwitchLook.Pill} />
      </View>
      <View style={styles.nav}>
        {NAV.map(({ label, path: href, Icon }) => (
          <SideRow
            key={label}
            label={label}
            Icon={Icon}
            count={href === '/inbox' ? waiting : 0}
            on={path === href || (href === '/inbox' && path.startsWith('/inbox/'))}
            onPress={() => router.navigate(href as never)}
          />
        ))}
      </View>
      {path === '/' ? (
        <View style={styles.chats}>
          <ChatList selected={openChat} onPick={setOpenChat} />
        </View>
      ) : null}
      {path === '/' ? null : <View style={styles.spacer} />}
      <AccountRow />
    </View>
  );
}

const styles = StyleSheet.create({
  side: { width: SIDEBAR_WIDTH, backgroundColor: dash.app },
  brand: { flexDirection: 'row', alignItems: 'center', gap: dash.gap, height: dash.rowHeight, marginTop: dash.brandMargin, marginHorizontal: dash.brandMargin, marginBottom: dash.gap, paddingLeft: dash.brandPadLeft },
  wordmark: { color: dash.ink, fontFamily: face.body, fontSize: dash.wordmarkSize, letterSpacing: dash.wordmarkTracking },
  team: { marginHorizontal: dash.navPadX, marginBottom: dash.brandMargin },
  nav: { gap: dash.navGap, paddingHorizontal: dash.navPadX },
  row: { flexDirection: 'row', alignItems: 'center', gap: dash.gap, height: dash.rowHeight, paddingHorizontal: dash.rowPadX, borderRadius: dash.rowRadius },
  hover: { backgroundColor: dash.hover },
  on: { backgroundColor: dash.pill },
  label: { color: dash.ink2, fontFamily: face.body, fontSize: dash.fontSize, letterSpacing: dash.tracking, flexShrink: 1 },
  labelOn: { color: dash.ink },
  badge: { marginLeft: 'auto', minWidth: BADGE_SIZE, height: BADGE_SIZE, paddingHorizontal: space.s1, borderRadius: radius.full, backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: color.accentInk, fontFamily: face.strong, fontSize: font.small },
  chats: { flex: 1, marginTop: dash.brandMargin, borderTopWidth: 1, borderTopColor: dash.line },
  spacer: { flex: 1 },
  account: { flexDirection: 'row', alignItems: 'center', gap: dash.gap, height: dash.rowHeight, marginVertical: dash.brandMargin, marginHorizontal: dash.navPadX, paddingLeft: dash.facePadLeft, paddingRight: dash.rowPadX, borderRadius: dash.rowRadius },
  face: { width: dash.faceSize, height: dash.faceSize, borderRadius: dash.faceSize / 2, backgroundColor: dash.accent, alignItems: 'center', justifyContent: 'center' },
  initial: { color: dash.accentInk, fontFamily: face.strong, fontSize: font.small }
});
