import type { WebViewProps } from 'react-native-webview';

export function guarded(props: WebViewProps, visible: boolean, free: () => void): WebViewProps {
  if (visible) {
    return props;
  }

  return { ...props, onMessage: undefined, onContentProcessDidTerminate: free };
}
