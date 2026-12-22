import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { TAP, color, radius, space, type } from '../theme';

export enum ButtonLook {
  Primary = 'primary',
  Secondary = 'secondary',
  Plain = 'plain',
  Danger = 'danger'
}

type Look = { box: object; text: object };

const LOOKS: Record<ButtonLook, Look> = {
  [ButtonLook.Primary]: { box: { backgroundColor: color.primary }, text: { color: color.primaryInk } },
  [ButtonLook.Secondary]: { box: { backgroundColor: color.tile }, text: { color: color.text } },
  [ButtonLook.Plain]: { box: {}, text: { color: color.text2 } },
  [ButtonLook.Danger]: { box: { backgroundColor: color.tile }, text: { color: color.statusInk } }
};

type Props = { label: string; onPress: () => void; look?: ButtonLook; disabled?: boolean; icon?: ReactNode };

export function Button({ label, onPress, look = ButtonLook.Primary, disabled = false, icon }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.base, LOOKS[look].box, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {icon}
      <Text style={[type.label, LOOKS[look].text]}>{label}</Text>
    </Pressable>
  );
}

const PRESSED_OPACITY = 0.7;
const DISABLED_OPACITY = 0.4;

const styles = StyleSheet.create({
  base: { minHeight: TAP + space.s1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s4, flexDirection: 'row', gap: space.s2 },
  pressed: { opacity: PRESSED_OPACITY },
  disabled: { opacity: DISABLED_OPACITY }
});
