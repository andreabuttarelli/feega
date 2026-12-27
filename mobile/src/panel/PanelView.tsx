import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useApp } from '../app-state';
import { API_BASE } from '../config';
import { panelAddress, sessionRequest } from './panel';

const GROUND = '#080808';

export function PanelView() {
  const { session } = useApp();
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const tokens = session ? { access_token: session.access_token, refresh_token: session.refresh_token } : null;

  useEffect(() => {
    if (!tokens) {
      return;
    }

    const { url, init } = sessionRequest(API_BASE, tokens);
    void fetch(url, { ...init, credentials: 'include' }).then((reply) => setReady(reply.ok), () => setReady(false));
  }, [tokens?.access_token, tokens?.refresh_token]);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      {ready ? <WebView source={{ uri: panelAddress(API_BASE, process.env.EXPO_PUBLIC_PANEL_DEV_URL, __DEV__) }} sharedCookiesEnabled style={styles.page} originWhitelist={['https://*', 'http://localhost:*']} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: GROUND },
  page: { flex: 1, backgroundColor: GROUND }
});
