import { Ionicons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dash } from '../../src/dashboard';
import { Nav } from '../../src/layout';
import { brand, face } from '../../src/theme';
import { useLayout } from '../../src/ui/Centered';
import { ProjectSwitch } from '../../src/ui/ProjectSwitch';
import { Sidebar } from '../../src/ui/Sidebar';

const TAB_BAR_HEIGHT = 76;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { nav } = useLayout();
  const sidebar = nav === Nav.Sidebar;
  const bar = { backgroundColor: brand.bg, borderTopColor: brand.line, height: TAB_BAR_HEIGHT + insets.bottom, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 16) };

  return (
    <View style={styles.root}>
      {sidebar ? <Sidebar /> : null}
      <View style={styles.main}>
        <Tabs
          screenOptions={{
            headerShown: !sidebar,
            headerStyle: { backgroundColor: brand.bg }, headerShadowVisible: false,
            headerTintColor: brand.ink,
            headerTitle: () => <ProjectSwitch />,
            headerTitleAlign: 'left',
            headerRight: () => (
              <Link href="/settings" style={{ marginRight: 16 }} accessibilityLabel="Settings">
                <Ionicons name="settings-outline" size={22} color={brand.ink} />
              </Link>
            ),
            tabBarStyle: sidebar ? { display: 'none' } : bar,
            tabBarActiveTintColor: brand.accent,
            tabBarInactiveTintColor: brand.ink3,
            tabBarLabelStyle: { fontFamily: face.strong, fontSize: 12, lineHeight: 16 },
            sceneStyle: { backgroundColor: sidebar ? dash.app : brand.bg }
          }}
        >
          <Tabs.Screen name="index" options={{ title: 'chats', tabBarIcon: ({ color: tint, size }) => <Ionicons name="chatbubbles" color={tint as string} size={size} /> }} />
          <Tabs.Screen name="swipes" options={{ title: 'swipes', tabBarIcon: ({ color: tint, size }) => <Ionicons name="albums" color={tint as string} size={size} /> }} />
          <Tabs.Screen name="projects" options={{ title: 'projects', tabBarIcon: ({ color: tint, size }) => <Ionicons name="folder" color={tint as string} size={size} /> }} />
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: brand.bg },
  main: { flex: 1 }
});
