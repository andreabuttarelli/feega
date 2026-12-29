import { Tabs, usePathname } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dash } from '../../src/dashboard';
import { Nav } from '../../src/layout';
import { TABLET_HOME } from '../../src/state/tablet-home';
import { color, space } from '../../src/theme';
import { ConnectionBanner } from '../../src/ui/ConnectionBanner';
import { useWideSurface } from '../../src/editor/use-wide-surface';
import { DeckProvider } from '../../src/ui/DeckProvider';
import { useLayout } from '../../src/ui/Centered';
import { Sidebar } from '../../src/ui/Sidebar';
import { useDecisionNotice } from '../../src/ui/use-decision-notice';
import { useSendHeld } from '../../src/ui/use-send-held';

export default function TabsLayout() {
  return (
    <DeckProvider>
      <TabsWithBadge />
    </DeckProvider>
  );
}

function TabsWithBadge() {
  const insets = useSafeAreaInsets();
  const { nav } = useLayout();
  const path = usePathname();
  const wide = nav === Nav.Sidebar;
  const start = TABLET_HOME && wide && path === '/';
  const sidebar = wide && !start;
  useDecisionNotice();
  useWideSurface();
  useSendHeld();

  return (
    <View style={styles.root}>
      {sidebar ? <Sidebar /> : null}
      <View style={styles.main}>
        <Tabs
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: sidebar ? dash.app : color.panel } }}
          tabBar={() => null}
        >
          <Tabs.Screen name="index" options={{ title: 'Chats' }} />
          <Tabs.Screen name="projects" options={{ title: 'Projects' }} />
          <Tabs.Screen name="swipes" options={{ title: 'Swipes' }} />
        </Tabs>
        {start ? null : <ConnectionBanner style={{ paddingBottom: Math.max(sidebar ? 0 : insets.bottom, space.s2) }} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: color.panel },
  main: { flex: 1 }
});
