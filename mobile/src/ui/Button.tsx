import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, face, radius, space, type } from '../theme';

export enum ButtonLook {
  Primary = 'primary',
  Light = 'light',
  Secondary = 'secondary',
  Plain = 'plain',
  Danger = 'danger'
}

const LARGE_HEIGHT = 58;
const PRIMARY_HEIGHT = 58;
export const BUTTON_HEIGHT = 54;
const SMALL_HEIGHT = 32;
const SMALL_SLOP = (TAP - SMALL_HEIGHT) / 2;

type Look = { box: object; text: object };

const LOOKS: Record<ButtonLook, Look> = {
  [ButtonLook.Primary]: { box: { backgroundColor: color.primary, minHeight: PRIMARY_HEIGHT }, text: { color: color.primaryInk } },
  [ButtonLook.Light]: { box: { backgroundColor: color.paper }, text: { color: color.paperInk } },
  [ButtonLook.Secondary]: { box: { backgroundColor: color.tile }, text: { color: color.text } },
  [ButtonLook.Plain]: { box: { paddingHorizontal: space.s3 }, text: { color: color.text2 } },
  [ButtonLook.Danger]: { box: { backgroundColor: color.tile }, text: { color: color.statusInk } }
};

export enum ButtonSize {
  Regular = 'regular',
  Large = 'large',
  Small = 'small'
}

type Props = { label: string; onPress: () => void; look?: ButtonLook; disabled?: boolean; icon?: ReactNode; size?: ButtonSize };

export function Button({ label, onPress, look = ButtonLook.Primary, disabled = false, icon, size = ButtonSize.Regular }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={size === ButtonSize.Small ? SMALL_SLOP : undefined}
      style={({ pressed }) => [styles.base, size === ButtonSize.Large && styles.large, LOOKS[look].box, size === ButtonSize.Small && styles.small, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.label, size === ButtonSize.Small && styles.smallLabel, LOOKS[look].text, disabled && styles.disabledText]}>{label}</Text>
    </Pressable>
  );
}

const ICON_BOX = 20;
const PRESSED_OPACITY = 0.7;

const styles = StyleSheet.create({
  base: { minHeight: BUTTON_HEIGHT, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s4 },
  large: { minHeight: LARGE_HEIGHT },
  small: { minHeight: SMALL_HEIGHT, height: SMALL_HEIGHT, paddingHorizontal: space.s4 },
  smallLabel: type.label,
  icon: { position: 'absolute', left: space.s4, width: ICON_BOX, alignItems: 'center' },
  label: { ...type.body, fontFamily: face.strong },
  pressed: { opacity: PRESSED_OPACITY },
  disabled: { backgroundColor: color.tile },
  disabledText: { color: color.text3 }
});
