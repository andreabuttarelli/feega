import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DiffLine, lineDiff } from '../state/diff';
import type { Diff } from '../transport/types';
import { MONO, color, font, leading, radius, space } from '../theme';

const MARK: Record<DiffLine, string> = { [DiffLine.Same]: '  ', [DiffLine.Removed]: '- ', [DiffLine.Added]: '+ ' };

export function DiffView({ diff }: { diff: Diff }) {
  const rows = lineDiff(diff.before, diff.after);
  const added = rows.filter((row) => row.kind === DiffLine.Added).length;
  const removed = rows.filter((row) => row.kind === DiffLine.Removed).length;

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Text style={styles.path} numberOfLines={1}>{diff.path}</Text>
        <Text style={styles.added}>+{added}</Text>
        <Text style={styles.removed}>-{removed}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ minWidth: '100%' }}>
        <View>
          {rows.map((row, at) => (
            <Text key={at} style={[styles.line, row.kind === DiffLine.Added && styles.addedLine, row.kind === DiffLine.Removed && styles.removedLine]}>
              {MARK[row.kind]}{row.text}
            </Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderRadius: radius.sm, backgroundColor: color.panel },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingHorizontal: space.s3, paddingVertical: space.s2, borderBottomWidth: 1, borderBottomColor: color.divider },
  path: { flex: 1, color: color.text2, fontFamily: MONO, fontSize: font.small },
  added: { color: color.accent, fontFamily: MONO, fontSize: font.small },
  removed: { color: color.statusInk, fontFamily: MONO, fontSize: font.small },
  line: { paddingHorizontal: space.s3, color: color.text3, fontFamily: MONO, fontSize: font.small, lineHeight: leading.m },
  addedLine: { color: color.text, backgroundColor: color.accentSoft },
  removedLine: { color: color.text, backgroundColor: color.statusBg }
});
