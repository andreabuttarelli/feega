import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppStateProvider, Phase, useApp } from '../src/app-state';
import { BillingProvider } from '../src/purchases/billing';
import { brand, color } from '../src/theme';

function Routes() {
  const { phase, onboarded, session, demo } = useApp();
  if (phase === Phase.Loading) {
    return null;
  }

  const signedIn = session !== null;
  const ready = demo || signedIn;

  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: brand.bg }, headerShadowVisible: false, headerTintColor: brand.ink, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: color.backdrop } }}>
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
      <Stack.Protected guard={!onboarded && !signedIn && !demo}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={onboarded && !signedIn && !demo}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn || demo}>
        <Stack.Screen name="connect" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: 'settings', headerTitleStyle: { fontFamily: 'BdoGrotesk-Semibold' } }} />
        <Stack.Screen name="paywall" options={{ title: '', presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={ready}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="thread/[id]" options={{ title: '' }} />
        <Stack.Screen name="page" options={{ presentation: 'fullScreenModal', headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

const FONTS = {
  'BdoGrotesk-Medium': require('../assets/fonts/BdoGrotesk-Medium.ttf'),
  'BdoGrotesk-Semibold': require('../assets/fonts/BdoGrotesk-Semibold.ttf'),
  'InstrumentSerif-Regular': require('../assets/fonts/InstrumentSerif-Regular.ttf'),
  'FragmentMono-Regular': require('../assets/fonts/FragmentMono-Regular.ttf')
};

export default function RootLayout() {
  const [loaded] = useFonts(FONTS);
  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.backdrop }}>
      <AppStateProvider>
        <BillingProvider>
          <StatusBar style="light" />
          <Routes />
        </BillingProvider>
      </AppStateProvider>
    </GestureHandlerRootView>
  );
}
