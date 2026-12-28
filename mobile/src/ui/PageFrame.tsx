import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { useHardwareBack } from '../nav/use-back';
import { color } from '../theme';
import { pageSourceOf } from './page-source';

type Props = { url: string; onFail: () => void };

export function PageFrame({ url, onFail }: Props) {
  const web = useRef<WebView<object>>(null);
  const [canGoBack, setCanGoBack] = useState(false);

  const onNavChange = useCallback((state: WebViewNavigation) => {
    setCanGoBack(state.canGoBack);
  }, []);

  const handleBack = useCallback(() => {
    if (!canGoBack) {
      return false;
    }

    web.current?.goBack();

    return true;
  }, [canGoBack]);

  useHardwareBack(handleBack);

  return (
    <WebView
      ref={web}
      source={pageSourceOf(url)}
      style={{ flex: 1, backgroundColor: color.black }}
      domStorageEnabled
      mixedContentMode="compatibility"
      setSupportMultipleWindows={false}
      onError={onFail}
      renderError={() => <View />}
      onNavigationStateChange={onNavChange}
    />
  );
}
