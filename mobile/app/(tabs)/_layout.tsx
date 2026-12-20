import { Ionicons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { brand, face } from '../../src/theme';
import { ProjectSwitch } from '../../src/ui/ProjectSwitch';

const TAB_BAR_HEIGHT = 76;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: brand.bg }, headerShadowVisible: false,
        headerTintColor: brand.ink,
        headerTitle: () => <ProjectSwitch />,
        headerTitleAlign: 'left',
        headerRight: () => (
          <Link href="/settings" style={{ marginRight: 16 }} accessibilityLabel="Settings">
            <Ionicons name="settings-outline" size={22} color={brand.ink} />
          </Link>
        ),
        tabBarStyle: { backgroundColor: brand.bg, borderTopColor: brand.line, height: TAB_BAR_HEIGHT + insets.bottom, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 16) },
        tabBarActiveTintColor: brand.accent,
        tabBarInactiveTintColor: brand.ink3,
        tabBarLabelStyle: { fontFamily: face.strong, fontSize: 12, lineHeight: 16 },
        sceneStyle: { backgroundColor: brand.bg }
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'chats', tabBarIcon: ({ color: tint, size }) => <Ionicons name="chatbubbles" color={tint as string} size={size} /> }} />
      <Tabs.Screen name="swipes" options={{ title: 'swipes', tabBarIcon: ({ color: tint, size }) => <Ionicons name="albums" color={tint as string} size={size} /> }} />
      <Tabs.Screen name="projects" options={{ title: 'projects', tabBarIcon: ({ color: tint, size }) => <Ionicons name="folder" color={tint as string} size={size} /> }} />
    </Tabs>
  );
}
