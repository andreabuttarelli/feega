import { StyleSheet, Text, View } from 'react-native';
import type { Diff } from '../transport/types';
import { MONO, color, font, radius, space } from '../theme';
import { changedLines } from './diff-lines';

export function DiffBlock({ diff, path = diff.path }: { diff: Diff; path?: string | null }) {
  return (
    <View style={styles.box}>
      {path !== null && <Text style={styles.path} numberOfLines={1}>{path}</Text>}
      {changedLines(diff).map((line, at) => (
        <Text key={at} style={[styles.line, line.added ? styles.added : styles.removed]} numberOfLines={1}>{line.added ? '+ ' : '- '}{line.text}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.s1, padding: space.s2, borderRadius: radius.sm, backgroundColor: color.panel },
  path: { color: color.text2, fontFamily: MONO, fontSize: font.small, marginBottom: space.s1 },
  line: { fontFamily: MONO, fontSize: font.small },
  added: { color: color.online },
  removed: { color: color.text3 }
});
