import { Tabs, router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../../src/theme';
import { ConnectionBanner } from '../../src/ui/ConnectionBanner';
import { DeckProvider, useDeck } from '../../src/ui/DeckProvider';
import { TabBar } from '../../src/ui/kit/TabBar';

const BAR_HEIGHT = 92;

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

  useEffect(() => router.navigate('/projects'), []);

  return (
    <View style={styles.root}>
      <View style={styles.main}>
        <Tabs
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.panel } }}
          tabBar={({ state, navigateToTab }) => <TabBar routes={state.routes} index={state.index} onPick={navigateToTab} waiting={waiting} />}
        >
          <Tabs.Screen name="projects" options={{ title: 'Projects' }} />
          <Tabs.Screen name="index" options={{ title: 'Chats' }} />
          <Tabs.Screen name="swipes" options={{ title: 'Swipes' }} />
        </Tabs>
        <ConnectionBanner style={{ bottom: BAR_HEIGHT + insets.bottom }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: color.panel },
  main: { flex: 1 }
});
