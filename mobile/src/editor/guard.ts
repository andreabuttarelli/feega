import type { WebViewProps } from 'react-native-webview';

export function guarded(props: WebViewProps, attached: boolean, free: () => void): WebViewProps {
  if (attached) {
    return props;
  }

  return { ...props, onMessage: undefined, onContentProcessDidTerminate: free };
}
