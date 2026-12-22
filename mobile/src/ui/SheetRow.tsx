import { Check, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../theme';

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
      {selected ? <Check size={18} color={color.text} /> : null}
      {chevron ? <ChevronRight size={16} color={color.text3} /> : null}
    </Pressable>
  );
}

export const SheetGroup = ({ children }: { children: ReactNode }) => <View style={styles.group}>{children}</View>;

export const SheetNote = ({ text }: { text: string }) => <Text style={styles.empty}>{text}</Text>;

export function SheetLabel({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

const ROW_HEIGHT = TAP + space.s2;

const styles = StyleSheet.create({
  group: { gap: 0 },
  empty: { ...type.small, color: color.text3, paddingVertical: space.s4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: ROW_HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.divider },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.5 },
  text: { flex: 1, paddingVertical: space.s3, gap: space.s1 },
  title: type.body,
  note: { ...type.label, color: color.text3 },
  label: { ...type.label, color: color.text2, paddingTop: space.s6, paddingBottom: space.s2 }
});
