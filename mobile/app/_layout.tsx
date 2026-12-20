import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppStateProvider, Phase, useApp } from '../src/app-state';
import { color } from '../src/theme';

function Routes() {
  const { phase, onboarded, session, transport, demo } = useApp();
  if (phase === Phase.Loading) {
    return null;
  }

  const signedIn = session !== null;
  const ready = demo || (signedIn && transport !== null);

  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: color.panel }, headerShadowVisible: false, headerTintColor: color.text, contentStyle: { backgroundColor: color.backdrop } }}>
      <Stack.Protected guard={!onboarded && !signedIn && !demo}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={onboarded && !signedIn && !demo}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn || demo}>
        <Stack.Screen name="connect" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="thread/[id]" options={{ title: '' }} />
        <Stack.Screen name="page" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.backdrop }}>
      <AppStateProvider>
        <StatusBar style="light" />
        <Routes />
      </AppStateProvider>
    </GestureHandlerRootView>
  );
}
