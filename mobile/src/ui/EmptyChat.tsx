import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SUGGESTIONS, emptyLine } from '../state/empty-chat';
import { color, radius, space, type } from '../theme';
import { FeegoFace } from './FeegoFace';
import { TAP } from './SheetRow';

const FACE_SIZE = 64;

type Props = { onSuggest: (text: string) => void };

export function EmptyChat({ onSuggest }: Props) {
  return (
    <View style={styles.box}>
      <FeegoFace size={FACE_SIZE} />
      <Text style={styles.line}>{emptyLine()}</Text>
      <View style={styles.chips}>
        {SUGGESTIONS.map((suggestion) => (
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
