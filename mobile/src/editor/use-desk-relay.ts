import { useEffect, useRef, type RefObject } from 'react';
import type { WebView } from 'react-native-webview';
import { deskRelay, type OwnerPort } from './desk-relay';

export function useDeskRelay(port: OwnerPort | null, web: RefObject<WebView<object> | null>) {
  const relay = useRef<ReturnType<typeof deskRelay> | null>(null);

  useEffect(() => {
    if (!port) {
      return;
    }

    relay.current = deskRelay(port, (script) => web.current?.injectJavaScript(script));

    return () => {
      relay.current?.close();
      relay.current = null;
    };
  }, [port, web]);

  return (text: string) => relay.current?.said(text);
}
