import { Check, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, face, font, leading, radius, space } from '../theme';

export const TAP = 44;

type Props = { title: string; note?: string; lead?: ReactNode; selected?: boolean; chevron?: boolean; disabled?: boolean; onPress: () => void; label?: string };

export function SheetRow({ title, note, lead, selected = false, chevron = false, disabled = false, onPress, label }: Props) {
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ selected, disabled }}>
      {lead}
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {note ? <Text style={styles.note} numberOfLines={2}>{note}</Text> : null}
      </View>
      {selected ? <Check size={18} color={color.online} /> : null}
      {chevron ? <ChevronRight size={16} color={color.text3} /> : null}
    </Pressable>
  );
}

export const SheetGroup = ({ children }: { children: ReactNode }) => <View style={styles.group}>{children}</View>;

export const SheetNote = ({ text }: { text: string }) => <Text style={styles.empty}>{text}</Text>;

export function SheetLabel({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

const styles = StyleSheet.create({
  group: { gap: space.s2 },
  empty: { color: color.text3, fontFamily: face.body, fontSize: font.small, lineHeight: leading.b, textAlign: 'center', paddingVertical: space.s6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + 8, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.tile },
  pressed: { backgroundColor: color.lineStrong },
  disabled: { opacity: 0.5 },
  text: { flex: 1, paddingVertical: space.s2, gap: space.s1 },
  title: { color: color.text, fontFamily: face.body, fontSize: font.body },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m },
  label: { color: color.text3, fontFamily: face.strong, fontSize: font.small, textTransform: 'uppercase', letterSpacing: 0.6, paddingTop: space.s2 }
});
