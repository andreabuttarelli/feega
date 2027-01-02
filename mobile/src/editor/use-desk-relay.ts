import { useEffect, useRef, type RefObject } from 'react';
import type { WebView } from 'react-native-webview';
import { deskRelay, type OwnerPort } from './desk-relay';
import { keptChats } from './kept-chats';

export function useDeskRelay(port: OwnerPort | null, computer: string, web: RefObject<WebView<object> | null>) {
  const relay = useRef<ReturnType<typeof deskRelay> | null>(null);
  const listening = useRef(false);

  const start = () => {
    relay.current?.close();
    relay.current = port && listening.current ? deskRelay(port, (script) => web.current?.injectJavaScript(script), keptChats(computer)) : null;
  };

  useEffect(() => {
    start();

    return () => relay.current?.close();
  }, [port, computer, web]);

  return {
    loaded: () => {
      listening.current = true;
      start();
    },
    said: (text: string) => relay.current?.said(text)
  };
}
