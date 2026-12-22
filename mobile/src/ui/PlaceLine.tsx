import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Activity, Place, type Where } from '../state/runs';
import { color, face, font, radius, space } from '../theme';

type Props = { where: Where; onOpen: (run: string) => void };

const DOT: Record<Activity, string> = { [Activity.None]: color.text3, [Activity.Idle]: color.text3, [Activity.Working]: color.online };

export function PlaceLine({ where, onOpen }: Props) {
  const text = where.branch ? `${where.label} · ${where.branch}` : where.label;
  const opens = where.place === Place.Worktree && where.run !== null;

  const body = (
    <>
      <View style={[styles.dot, { backgroundColor: DOT[where.activity] }]} />
      <Text style={styles.text} numberOfLines={1}>{text}</Text>
      {opens && <ChevronRight size={14} color={color.text3} />}
    </>
  );

  return opens ? (
    <Pressable style={[styles.line, styles.tap]} onPress={() => onOpen(where.run!)} accessibilityRole="button" accessibilityLabel={`Works in ${text}. Open the run`}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.line} accessible accessibilityLabel={`Works in ${text}`}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 32, marginHorizontal: space.gutter, paddingHorizontal: space.s3, borderRadius: radius.lg },
  tap: { minHeight: 44 },
  dot: { width: 6, height: 6, borderRadius: radius.full },
  text: { flex: 1, color: color.text3, fontFamily: face.body, fontSize: font.small }
});
