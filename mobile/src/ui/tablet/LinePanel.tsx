import { useRef } from 'react';
import { KeyboardAvoidingView, Linking, StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { AppDesk, WebKind, appFlagScript, openChatScript, parseWebMessage } from '../../../../packages/app-bridge/src/bridge';
import { useApp } from '../../app-state';
import { useDeskRelay } from '../../editor/use-desk-relay';
import { color } from '../../theme';

const PANEL = require('../../../assets/panel/panel.html') as WebViewProps['source'];
const LOCAL_SCHEMES = ['file:', 'http://localhost', 'about:'];

const isLocal = (url: string) => LOCAL_SCHEMES.some((scheme) => url.startsWith(scheme));

export function LinePanel({ host, chat }: { host: string; chat: string }) {
  const { ownerLink } = useApp();
  const web = useRef<WebView<object>>(null);
  const relay = useDeskRelay(ownerLink(host), host, web);

  const loaded = () => {
    relay.loaded();
    chat && web.current?.injectJavaScript(openChatScript(chat));
  };

  const heard = (event: WebViewMessageEvent) => {
    const message = isLocal(event.nativeEvent.url) ? parseWebMessage(event.nativeEvent.data) : null;
    if (message?.type === WebKind.DeskSay) {
      relay.said(message.text);
    }
    if (message?.type === WebKind.Outside) {
      void Linking.openURL(message.url);
    }
  };

  const allow = ({ url }: { url: string }) => {
    if (isLocal(url)) {
      return true;
    }
    void Linking.openURL(url);

    return false;
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <WebView
        ref={web}
        source={PANEL!}
        style={styles.root}
        originWhitelist={['*']}
        injectedJavaScriptBeforeContentLoaded={appFlagScript(AppDesk.Remote)}
        onLoadEnd={loaded}
        onMessage={heard}
        onShouldStartLoadWithRequest={allow}
        onContentProcessDidTerminate={() => web.current?.reload()}
        bounces={false}
        scrollEnabled={false}
        contentInsetAdjustmentBehavior="never"
        hideKeyboardAccessoryView
        allowsLinkPreview={false}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel }
});
