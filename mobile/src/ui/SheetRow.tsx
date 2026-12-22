import { Check, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, face, font, radius, space } from '../theme';

type Props = { label: string; note?: string; icon?: ReactNode; onPress: () => void; chevron?: boolean; checked?: boolean; danger?: boolean };

export function SheetRow({ label, note, icon, onPress, chevron = false, checked = false, danger = false }: Props) {
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: checked }}>
      {icon}
      <View style={styles.text}>
        <Text style={[styles.label, danger && styles.danger]} numberOfLines={1}>{label}</Text>
        {note ? <Text style={styles.note} numberOfLines={1}>{note}</Text> : null}
      </View>
      {checked && <Check size={16} color={color.accent} />}
      {chevron && <ChevronRight size={16} color={color.text3} />}
    </Pressable>
  );
}

export const SheetGroup = ({ children }: { children: ReactNode }) => <View style={styles.group}>{children}</View>;

export const SheetNote = ({ text }: { text: string }) => <Text style={styles.empty}>{text}</Text>;

const styles = StyleSheet.create({
  group: { borderRadius: radius.group, backgroundColor: color.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: 52, paddingHorizontal: space.s4 },
  pressed: { backgroundColor: color.tile },
  text: { flex: 1, gap: 1 },
  label: { color: color.text, fontFamily: face.body, fontSize: font.body },
  danger: { color: color.primary },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.sm },
  empty: { color: color.text3, fontFamily: face.body, fontSize: font.sub, lineHeight: 21, textAlign: 'center', paddingVertical: space.s6 }
});
