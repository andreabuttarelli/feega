import { ShieldQuestion } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { askChoices } from '../state/ask-choices';
import { relativeTo } from '../state/project-path';
import { toolWords } from '../state/tool-words';
import type { Diff, PermissionOption } from '../transport/types';
import { color, face, font, leading, radius, space } from '../theme';
import { DiffBlock } from './DiffBlock';

export enum AskSize {
  Full = 'full',
  Compact = 'compact'
}

type Ask = { id: string; title: string; options: PermissionOption[]; diffs: Diff[]; reason?: string };

type Props = { ask: Ask; cwd?: string; who?: string; size: AskSize; onAnswer: (id: string, option: string) => void; onMore: () => void };

const BODY_SHARE = 0.3;
const COMPACT_TITLE_LINES = 2;
const BUTTON_MIN = 44;

export function AskCard({ ask, cwd, who, size, onAnswer, onMore }: Props) {
  const { height } = useWindowDimensions();
  const title = relativeTo(cwd, toolWords(ask.title));
  const allow = ask.options.find((option) => option.allows);
  const compact = size === AskSize.Compact;
  const shown = compact ? askChoices(ask.options).quick : ask.options;

  return (
    <View style={styles.card} accessibilityRole="alert">
      <View style={styles.head}>
        <ShieldQuestion size={14} color={color.primary} />
        <Text style={styles.label}>{who ? `${who} asks to` : 'Your agent asks to'}</Text>
      </View>
      {ask.reason && <Text style={styles.label}>{ask.reason}</Text>}
      {compact ? (
        <Text style={styles.title} numberOfLines={COMPACT_TITLE_LINES}>{title}</Text>
      ) : (
        <ScrollView style={{ maxHeight: height * BODY_SHARE }} contentContainerStyle={styles.body} showsVerticalScrollIndicator>
          <Text style={styles.title}>{title}</Text>
          {ask.diffs.map((diff) => {
            const path = relativeTo(cwd, diff.path);

            return <DiffBlock key={diff.path} diff={diff} path={title.includes(path) ? null : path} />;
          })}
        </ScrollView>
      )}
      <View style={compact ? styles.row : styles.column}>
        {shown.map((option) => (
          <Pressable key={option.id} style={[styles.button, compact && styles.share, option === allow ? styles.allow : styles.reject]} accessibilityRole="button" accessibilityLabel={option.name} onPress={() => onAnswer(ask.id, option.id)}>
            <Text style={option === allow ? styles.allowText : styles.rejectText}>{option.name}</Text>
          </Pressable>
        ))}
        {compact && (
          <Pressable style={[styles.button, styles.more]} accessibilityRole="button" accessibilityLabel="More" onPress={onMore}>
            <Text style={styles.rejectText}>More</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.s2, marginHorizontal: space.gutter, marginTop: space.s2, padding: space.s3, borderRadius: radius.lg, backgroundColor: color.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  label: { color: color.statusInk, fontFamily: face.body, fontSize: font.small },
  body: { gap: space.s2 },
  title: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  column: { gap: space.s2 },
  row: { flexDirection: 'row', gap: space.s2 },
  button: { minHeight: BUTTON_MIN, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s2, borderRadius: radius.md },
  share: { flex: 1 },
  more: { backgroundColor: 'transparent' },
  reject: { backgroundColor: color.tile },
  rejectText: { color: color.text, fontSize: font.label, fontFamily: face.strong, textAlign: 'center' },
  allow: { backgroundColor: color.primary },
  allowText: { color: color.primaryInk, fontSize: font.label, fontFamily: face.strong, textAlign: 'center' }
});
