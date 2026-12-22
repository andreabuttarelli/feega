import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { color, face, font, radius, space } from '../theme';

export enum ButtonLook {
  Primary = 'primary',
  Quiet = 'quiet',
  Link = 'link'
}

type Look = { box: object; text: object };

const LABEL = { fontFamily: face.strong, fontSize: font.body };

const LOOKS: Record<ButtonLook, Look> = {
  [ButtonLook.Primary]: { box: { height: 44, backgroundColor: color.primary }, text: { ...LABEL, color: color.primaryInk } },
  [ButtonLook.Quiet]: { box: { height: 44, backgroundColor: color.tile }, text: { ...LABEL, color: color.text } },
  [ButtonLook.Link]: { box: { height: 32 }, text: { ...LABEL, fontFamily: face.body, fontSize: font.md, color: color.text2 } }
};

type Props = { label: string; onPress: () => void; look?: ButtonLook; disabled?: boolean; icon?: ReactNode };

export function Button({ label, onPress, look = ButtonLook.Primary, disabled = false, icon }: Props) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.base, LOOKS[look].box, disabled && styles.disabled]}>
      {icon}
      <Text style={LOOKS[look].text as never}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s4, flexDirection: 'row', gap: space.s2 },
  disabled: { opacity: 0.4 }
});
