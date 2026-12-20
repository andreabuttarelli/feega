import { Ionicons } from '@expo/vector-icons';
import { Link, router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { brand, face, space } from '../theme';
import { ChatList } from './ChatList';
import { ProjectSwitch } from './ProjectSwitch';

export const SIDEBAR_WIDTH = 380;

const NAV = [
  { label: 'chats', path: '/', href: '/' },
  { label: 'swipes', path: '/swipes', href: '/swipes' },
  { label: 'projects', path: '/projects', href: '/projects' }
] as const;

export function Sidebar() {
  const path = usePathname();
  const { openChat, setOpenChat } = useApp();

  return (
    <View style={styles.side}>
      <View style={styles.head}>
        <ProjectSwitch />
        <Link href="/settings" accessibilityLabel="Settings">
          <Ionicons name="settings-outline" size={22} color={brand.ink} />
        </Link>
      </View>
      <View style={styles.nav}>
        {NAV.map((item) => (
          <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => router.navigate(item.href)}>
            <Text style={[styles.item, path === item.path && styles.on]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.rule} />
      {path === '/' ? <ChatList selected={openChat} onPick={setOpenChat} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  side: { width: SIDEBAR_WIDTH, backgroundColor: brand.bg, borderRightWidth: 1, borderRightColor: brand.line },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.s4, paddingTop: space.s4, paddingBottom: space.s2 },
  nav: { gap: space.s2, paddingHorizontal: space.s4, paddingVertical: space.s3 },
  item: { color: brand.ink3, fontFamily: face.strong, fontSize: 24, letterSpacing: -0.8 },
  on: { color: brand.accent },
  rule: { height: 1, backgroundColor: brand.line }
});
