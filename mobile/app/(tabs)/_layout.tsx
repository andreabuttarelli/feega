import { Ionicons } from '@expo/vector-icons';
import { Link, Tabs } from 'expo-router';
import { color } from '../../src/theme';
import { ProjectSwitch } from '../../src/ui/ProjectSwitch';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: color.panel }, headerShadowVisible: false,
        headerTintColor: color.text,
        headerTitle: () => <ProjectSwitch />,
        headerTitleAlign: 'left',
        headerRight: () => (
          <Link href="/settings" style={{ marginRight: 16 }} accessibilityLabel="Settings">
            <Ionicons name="settings-outline" size={22} color={color.text} />
          </Link>
        ),
        tabBarStyle: { backgroundColor: color.panel, borderTopColor: color.divider },
        tabBarActiveTintColor: color.accent,
        tabBarInactiveTintColor: color.text3,
        sceneStyle: { backgroundColor: color.panel }
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Chats', tabBarIcon: ({ color: tint, size }) => <Ionicons name="chatbubbles" color={tint as string} size={size} /> }} />
      <Tabs.Screen name="swipes" options={{ title: 'Swipes', tabBarIcon: ({ color: tint, size }) => <Ionicons name="albums" color={tint as string} size={size} /> }} />
      <Tabs.Screen name="projects" options={{ title: 'Projects', tabBarIcon: ({ color: tint, size }) => <Ionicons name="folder" color={tint as string} size={size} /> }} />
    </Tabs>
  );
}
