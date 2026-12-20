import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { brand, color, face, font, radius } from '../theme';

export enum ButtonLook {
  Primary = 'primary',
  Quiet = 'quiet',
  Orange = 'orange',
  White = 'white',
  Outline = 'outline'
}

type Look = { box: object; text: object };

const LOOKS: Record<ButtonLook, Look> = {
  [ButtonLook.Primary]: { box: { backgroundColor: color.text }, text: { color: color.panel, fontSize: 14, fontWeight: '600' } },
  [ButtonLook.Quiet]: { box: { borderWidth: 1, borderColor: color.divider }, text: { color: color.text, fontSize: font.body - 1, fontWeight: '600' } },
  [ButtonLook.Orange]: { box: { backgroundColor: brand.accent }, text: { color: '#fff', fontFamily: face.strong, fontSize: 17, letterSpacing: -0.34, textTransform: 'lowercase' } },
  [ButtonLook.White]: { box: { backgroundColor: '#fff' }, text: { color: '#000', fontFamily: face.strong, fontSize: 17, letterSpacing: -0.34, textTransform: 'lowercase' } },
  [ButtonLook.Outline]: { box: { borderWidth: 1, borderColor: brand.lineStrong }, text: { color: '#fff', fontFamily: face.strong, fontSize: 17, letterSpacing: -0.34, textTransform: 'lowercase' } }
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
  base: { height: 52, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26, flexDirection: 'row', gap: 10 },
  disabled: { opacity: 0.4 }
});
