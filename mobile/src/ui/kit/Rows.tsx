import { ChevronRight } from 'lucide-react-native';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TAP, color, space, type } from '../../theme';

export enum Tone {
  Normal = 'normal',
  Danger = 'danger'
}

const ROW_HEIGHT = TAP + space.s2;
const PRESSED_FILL = color.card;
const CHEVRON = 16;

type RowProps = {
  title: string;
  note?: string;
  value?: string;
  lead?: ReactNode;
  trail?: ReactNode;
  tone?: Tone;
  chevron?: boolean;
  onPress?: () => void;
  label?: string;
};

export function Row({ title, note, value, lead, trail, tone = Tone.Normal, chevron = false, onPress, label }: RowProps) {
  const body = (
    <>
      {lead}
      <View style={styles.text}>
        <Text style={[type.body, tone === Tone.Danger && styles.danger]} numberOfLines={1}>{title}</Text>
        {note ? <Text style={styles.note} numberOfLines={2}>{note}</Text> : null}
      </View>
      {value ? <Text style={styles.value} numberOfLines={1}>{value}</Text> : null}
      {trail}
      {chevron ? <ChevronRight size={CHEVRON} color={color.text3} /> : null}
    </>
  );

  if (!onPress) {
    return <View style={styles.row} accessible accessibilityLabel={label ?? [title, value].filter(Boolean).join(', ')}>{body}</View>;
  }

  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? title}>
      {body}
    </Pressable>
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  const rows = Children.toArray(children);

  return (
    <View style={styles.section}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      <View>
        {rows.map((row, at) => (
          <View key={at} style={at > 0 && styles.divided}>{row}</View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  pressed: { backgroundColor: PRESSED_FILL },
  text: { flex: 1, paddingVertical: space.s2, gap: space.s1 },
  note: { ...type.small, color: color.text3 },
  value: { ...type.body, color: color.text2, flexShrink: 1 },
  danger: { color: color.statusInk },
  section: { gap: space.s1 },
  sectionTitle: { ...type.small, color: color.text3, paddingBottom: space.s1 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.divider }
});
