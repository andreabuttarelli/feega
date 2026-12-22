import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

const BLANK = 'about:blank';

export enum Scroll {
  Free = 'free',
  Locked = 'locked'
}

export function SafeFrame({ html, label, scroll = Scroll.Free }: { html: string; label: string; scroll?: Scroll }) {
  return (
    <WebView
      style={styles.frame}
      source={{ html }}
      originWhitelist={[BLANK]}
      javaScriptEnabled={false}
      domStorageEnabled={false}
      cacheEnabled={false}
      incognito
      opaque={false}
      scrollEnabled={scroll === Scroll.Free}
      bounces={scroll === Scroll.Free}
      allowsLinkPreview={false}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(request) => request.url === BLANK}
      accessibilityLabel={label}
    />
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: 'transparent' }
});
