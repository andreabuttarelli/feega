import { Check, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, face, font, radius, space } from '../theme';

export const TAP = 44;

type Props = { title: string; note?: string; lead?: ReactNode; selected?: boolean; chevron?: boolean; onPress: () => void; label?: string };

export function SheetRow({ title, note, lead, selected = false, chevron = false, onPress, label }: Props) {
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ selected }}>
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

export function SheetLabel({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: TAP + 8, paddingHorizontal: space.s3, borderRadius: radius.group, backgroundColor: color.tile },
  pressed: { backgroundColor: color.lineStrong },
  text: { flex: 1, paddingVertical: space.s2, gap: 2 },
  title: { color: color.text, fontFamily: face.body, fontSize: font.body },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.md, lineHeight: 18 },
  label: { color: color.text3, fontFamily: face.strong, fontSize: font.sm, textTransform: 'uppercase', letterSpacing: 0.6, paddingTop: space.s2 }
});
