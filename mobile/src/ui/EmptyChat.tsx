import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FREE_LINE, FREE_SUGGESTIONS, Reach, SUGGESTIONS, emptyLine } from '../state/empty-chat';
import { color, radius, space, type } from '../theme';
import { AgentFace } from './AgentFace';
import { FeegoFace } from './FeegoFace';
import { givenName, type Speaker } from '../state/speaker';
import { TAP } from './SheetRow';

const FACE_SIZE = 64;

type Props = { onSuggest: (text: string) => void; speaker?: Speaker; project?: string; reach?: Reach };

export function EmptyChat({ onSuggest, speaker, project, reach = Reach.Projects }: Props) {
  const line = project ? emptyLine(givenName(speaker)) : FREE_LINE;
  const suggestions = project ? SUGGESTIONS : FREE_SUGGESTIONS[reach];

  return (
    <View style={styles.box}>
      {speaker ? <AgentFace look={speaker.look} size={FACE_SIZE} /> : <FeegoFace size={FACE_SIZE} />}
      <Text style={styles.line}>{line}</Text>
      <View style={styles.chips}>
        {suggestions.map((suggestion) => (
          <Pressable key={suggestion} style={styles.chip} onPress={() => onSuggest(suggestion)} accessibilityRole="button" accessibilityLabel={suggestion}>
            <Text style={styles.chipText}>{suggestion}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'flex-start', gap: space.s4, paddingVertical: space.s8 },
  line: { ...type.title, color: color.text },
  chips: { gap: space.s2, alignItems: 'flex-start' },
  chip: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.tile },
  chipText: type.body
});
