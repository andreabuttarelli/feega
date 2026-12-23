import { ActivityIndicator } from 'react-native';
import { color } from '../theme';

export function Wait() {
  return <ActivityIndicator color={color.primary} />;
}
