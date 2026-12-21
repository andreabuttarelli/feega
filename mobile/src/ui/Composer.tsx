import { ArrowUp, Plus, Square } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { color, font, radius, space } from '../theme';

const ROUND_SIZE = 24;

type Props = { onSend: (text: string) => void; onStop?: () => void; working?: boolean; placeholder?: string };

export function Composer({ onSend, onStop, working = false, placeholder = 'Message the agent' }: Props) {
  const [text, setText] = useState('');
  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }

    onSend(trimmed);
    setText('');
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={color.text3}
          onSubmitEditing={submit}
          returnKeyType="send"
          submitBehavior="submit"
          multiline
        />
        <View style={styles.send}>
          <View style={styles.tools}>
            <Pressable style={styles.round} accessibilityLabel="Add context">
              <Plus size={14} color={color.text} />
            </Pressable>
          </View>
          <View style={styles.tools}>
            {working && (
              <Pressable style={styles.round} onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop">
                <Square size={12} color={color.text} fill={color.text} />
              </Pressable>
            )}
            <Pressable style={[styles.round, styles.primary]} onPress={submit} accessibilityLabel="Send">
              <ArrowUp size={14} color={color.accentInk} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space.s2, backgroundColor: color.panel },
  composer: { gap: 6, padding: space.s2, borderWidth: 1, borderColor: color.fieldBorder, borderRadius: radius.md, backgroundColor: color.input },
  input: { padding: 0, outlineWidth: 0, color: color.text, fontSize: font.body, lineHeight: 22.5, minHeight: 22.5, maxHeight: 120 },
  send: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s2 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  round: { width: ROUND_SIZE, height: ROUND_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { backgroundColor: color.primary }
});
