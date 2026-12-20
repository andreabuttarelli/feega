import { Pressable, StyleSheet, Text } from 'react-native';
import { color, font, radius } from '../theme';

export enum ButtonLook {
  Primary = 'primary',
  Quiet = 'quiet'
}

type Props = { label: string; onPress: () => void; look?: ButtonLook; disabled?: boolean };

export function Button({ label, onPress, look = ButtonLook.Primary, disabled = false }: Props) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.base, look === ButtonLook.Primary ? styles.primary : styles.quiet, disabled && styles.disabled]}>
      <Text style={[styles.text, look === ButtonLook.Primary ? styles.primaryText : styles.quietText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primary: { backgroundColor: color.text },
  quiet: { borderWidth: 1, borderColor: color.divider },
  disabled: { opacity: 0.4 },
  text: { fontSize: 14, fontWeight: '600' },
  primaryText: { color: color.panel },
  quietText: { color: color.text, fontSize: font.body - 1 }
});
