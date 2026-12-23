import { Brain, ChevronDown, ChevronRight, Circle, CircleCheck, CircleDot } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ItemKind } from '../../transport/types';
import { color, face, font, leading, radius, space } from '../../theme';
import type { RowProps } from './env';

export function ThoughtRow({ item }: RowProps<ItemKind.Thought>) {
  const [open, setOpen] = useState(false);
  const Caret = open ? ChevronDown : ChevronRight;

  return (
    <View style={styles.card}>
      <Pressable style={styles.head} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Thinking">
        <Brain size={14} color={color.text3} />
        <Text style={styles.label}>Thinking</Text>
        <Caret size={14} color={color.text3} />
      </Pressable>
      {open && <Text style={styles.thought}>{item.text}</Text>}
    </View>
  );
}

const STATUS_ICON: Record<string, () => React.ReactNode> = {
  completed: () => <CircleCheck size={15} color={color.text2} />,
  in_progress: () => <CircleDot size={15} color={color.primary} />
};

export function PlanRow({ item }: RowProps<ItemKind.Plan>) {
  return (
    <View style={styles.card} accessibilityLabel="Plan">
      <Text style={styles.cardTitle}>Plan</Text>
      {item.entries.map((entry, at) => (
        <View key={at} style={styles.entry}>
          {(STATUS_ICON[entry.status] ?? (() => <Circle size={15} color={color.text3} />))()}
          <Text style={[styles.entryText, entry.status === 'completed' && styles.done]}>{entry.content}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.s2, paddingHorizontal: space.s3, paddingBottom: space.s2, borderRadius: radius.sm, backgroundColor: color.input },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44 },
  label: { flex: 1, color: color.text3, fontFamily: face.body, fontSize: font.label },
  thought: { color: color.text2, fontFamily: face.body, fontSize: font.label, lineHeight: leading.b, fontStyle: 'italic' },
  cardTitle: { paddingTop: space.s3, color: color.text3, fontFamily: face.body, fontSize: font.small },
  entry: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s2, minHeight: 28 },
  entryText: { flex: 1, color: color.text, fontFamily: face.body, fontSize: font.label, lineHeight: leading.b },
  done: { color: color.text3, textDecorationLine: 'line-through' }
});
