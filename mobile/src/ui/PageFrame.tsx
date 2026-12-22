import { WebView } from 'react-native-webview';
import { pageSourceOf } from './page-source';

type Props = { url: string };

export function PageFrame({ url }: Props) {
  return <WebView source={pageSourceOf(url)} style={{ flex: 1, backgroundColor: '#000' }} />;
}
