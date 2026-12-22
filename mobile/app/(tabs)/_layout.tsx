import { Ionicons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dash } from '../../src/dashboard';
import { Nav } from '../../src/layout';
import { color, face } from '../../src/theme';
import { useLayout } from '../../src/ui/Centered';
import { ProjectSwitch } from '../../src/ui/ProjectSwitch';
import { ConnectionBanner } from '../../src/ui/ConnectionBanner';
import { DeckProvider, useDeck } from '../../src/ui/DeckProvider';
import { Sidebar } from '../../src/ui/Sidebar';

const TAB_BAR_HEIGHT = 76;

export default function TabsLayout() {
  return (
    <DeckProvider>
      <TabsWithBadge />
    </DeckProvider>
  );
}

function TabsWithBadge() {
  const { waiting } = useDeck();
  const insets = useSafeAreaInsets();
  const { nav } = useLayout();
  const sidebar = nav === Nav.Sidebar;
  const bar = { backgroundColor: color.panel, borderTopColor: color.divider, height: TAB_BAR_HEIGHT + insets.bottom, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 16) };

  return (
    <View style={styles.root}>
      {sidebar ? <Sidebar /> : null}
      <View style={styles.main}>
        <Tabs
          screenOptions={{
            headerShown: !sidebar,
            headerStyle: { backgroundColor: color.panel }, headerShadowVisible: false,
            headerTintColor: color.text,
            headerTitle: () => <ProjectSwitch />,
            headerTitleAlign: 'left',
            headerRight: () => (
              <View style={{ flexDirection: 'row', gap: 20, marginRight: 16 }}>
                <Link href="/thread/new" accessibilityLabel="New chat">
                  <Ionicons name="create-outline" size={22} color={color.text} />
                </Link>
                <Link href="/settings" accessibilityLabel="Settings">
                  <Ionicons name="settings-outline" size={22} color={color.text} />
                </Link>
              </View>
            ),
            tabBarStyle: sidebar ? { display: 'none' } : bar,
            tabBarActiveTintColor: color.primary,
            tabBarInactiveTintColor: color.text3,
            tabBarLabelStyle: { fontFamily: face.strong, fontSize: 12, lineHeight: 16 },
            sceneStyle: { backgroundColor: sidebar ? dash.app : color.panel }
          }}
        >
          <Tabs.Screen name="index" options={{ title: 'Chats', tabBarIcon: ({ color: tint, size }) => <Ionicons name="chatbubbles" color={tint as string} size={size} /> }} />
          <Tabs.Screen name="swipes" options={{ title: 'Swipes', tabBarBadge: waiting > 0 ? waiting : undefined, tabBarBadgeStyle: { backgroundColor: color.primary, color: color.primaryInk, fontFamily: face.strong }, tabBarIcon: ({ color: tint, size }) => <Ionicons name="albums" color={tint as string} size={size} /> }} />
          <Tabs.Screen name="projects" options={{ title: 'Projects', tabBarIcon: ({ color: tint, size }) => <Ionicons name="folder" color={tint as string} size={size} /> }} />
        </Tabs>
        <ConnectionBanner style={{ bottom: sidebar ? 0 : TAB_BAR_HEIGHT + insets.bottom }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: color.panel },
  main: { flex: 1 }
});
