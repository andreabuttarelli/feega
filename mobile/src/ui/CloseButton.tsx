import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { color } from '../theme';
import { TAP } from './SheetRow';

export function CloseButton() {
  return (
    <Pressable style={styles.hit} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close">
      <X size={22} color={color.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' }
});
