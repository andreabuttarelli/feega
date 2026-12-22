import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

const BLANK = 'about:blank';

export function SafeFrame({ html, label }: { html: string; label: string }) {
  return (
    <WebView
      style={styles.frame}
      source={{ html }}
      originWhitelist={[BLANK]}
      javaScriptEnabled={false}
      domStorageEnabled={false}
      cacheEnabled={false}
      incognito
      allowsLinkPreview={false}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(request) => request.url === BLANK}
      accessibilityLabel={label}
    />
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: '#181818' }
});
