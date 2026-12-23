import { router } from 'expo-router';
import { View } from 'react-native';
import { PHONE_QR } from '../src/config';
import { color } from '../src/theme';
import { OwnComputerSheet } from '../src/ui/OwnComputerSheet';
import { PairScreen } from '../src/ui/pair/PairScreen';

export default function Connect() {
  if (PHONE_QR) {
    return <PairScreen />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.panel }}>
      <OwnComputerSheet onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </View>
  );
}
