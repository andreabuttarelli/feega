import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { turnsIn } from '../../state/fold-imported';
import { color, face, font, leading, radius, space } from '../../theme';
import { ItemKind, type Item } from '../../transport/types';
import type { RowProps } from './env';

const TAP = 44;

const lineOf = (item: Item): string | null => {
  if (item.kind === ItemKind.User) {
    return `You: ${item.text}`;
  }

  return item.kind === ItemKind.Agent ? item.text : null;
};

const plural = (count: number): string => (count === 1 ? '1 message' : `${count} messages`);

export function ImportedRow({ item }: RowProps<ItemKind.Imported>) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronDown : ChevronRight;
  const lines = item.items.flatMap((each) => lineOf(each) ?? []);

  return (
    <View style={styles.block}>
      <Pressable style={styles.head} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Imported conversation">
        <Chevron size={16} color={color.text2} />
        <Text style={styles.title} numberOfLines={1}>Imported conversation</Text>
        <Text style={styles.count}>{plural(turnsIn(item.items))}</Text>
      </Pressable>
      {open && (
        <View style={styles.body}>
          {lines.map((line, index) => (
            <Text key={index} style={styles.line}>{line}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: radius.lg, backgroundColor: color.tile, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP, paddingHorizontal: space.s3 },
  title: { flex: 1, color: color.text, fontFamily: face.strong, fontSize: font.body },
  count: { color: color.text3, fontFamily: face.body, fontSize: font.small },
  body: { gap: space.s2, paddingHorizontal: space.s3, paddingBottom: space.s3 },
  line: { color: color.text2, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m }
});
