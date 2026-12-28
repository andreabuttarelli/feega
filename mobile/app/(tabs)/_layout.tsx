import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShellLayout } from '../../src/layout';
import { color, space } from '../../src/theme';
import { ConnectionBanner } from '../../src/ui/ConnectionBanner';
import { useLayout } from '../../src/ui/Centered';
import { useDecisionNotice } from '../../src/ui/use-decision-notice';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { mode } = useLayout();
  const desktop = mode === ShellLayout.Desktop;
  useDecisionNotice();

  return (
    <View style={styles.root}>
      <View style={styles.main}>
        <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.panel } }} tabBar={() => null}>
          <Tabs.Screen name="index" options={{ title: 'Chats' }} />
          <Tabs.Screen name="projects" options={{ title: 'Projects' }} />
          <Tabs.Screen name="swipes" options={{ title: 'Swipes' }} />
        </Tabs>
        <ConnectionBanner style={{ paddingBottom: Math.max(desktop ? 0 : insets.bottom, space.s2) }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: color.panel },
  main: { flex: 1 }
});
