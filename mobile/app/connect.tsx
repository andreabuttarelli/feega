import { router } from 'expo-router';
import { View } from 'react-native';
import { color } from '../src/theme';
import { OwnComputerSheet } from '../src/ui/OwnComputerSheet';

export default function Connect() {
  return (
    <View style={{ flex: 1, backgroundColor: color.panel }}>
      <OwnComputerSheet onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </View>
  );
}
