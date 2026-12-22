import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SUGGESTIONS, emptyLine } from '../state/empty-chat';
import { color, face, font, radius, space } from '../theme';
import { Avatar } from './Avatar';
import { TAP } from './SheetRow';

const FACE_SIZE = 64;

type Props = { name: string; seed: string; onSuggest: (text: string) => void };

export function EmptyChat({ name, seed, onSuggest }: Props) {
  return (
    <View style={styles.box}>
      {seed ? <Avatar name={seed} size={FACE_SIZE} /> : null}
      <Text style={styles.line}>{emptyLine(name)}</Text>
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
  box: { alignItems: 'center', gap: space.s4, paddingVertical: space.s8, paddingHorizontal: space.s4 },
  line: { color: color.text2, fontFamily: face.body, fontSize: font.body, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s2 },
  chip: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.tile },
  chipText: { color: color.text, fontFamily: face.body, fontSize: font.sub }
});
