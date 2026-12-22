import { ArrowUp, Plus, Square } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, font, radius, space } from '../theme';

const ROUND_SIZE = 32;
const TOUCH_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };
const LINE_HEIGHT = 22.5;
const MAX_LINES = 6;

type Props = {
  value: string;
  onChange: (text: string) => void;
  above?: React.ReactNode;
  tools?: React.ReactNode;
  onSend: (text: string) => void;
  onStop?: () => void;
  onPlus?: () => void;
  working?: boolean;
  placeholder?: string;
};

export function Composer({ value, onChange, above, tools, onSend, onStop, onPlus, working = false, placeholder = 'Message the agent' }: Props) {
  const [typing, setTyping] = useState(false);
  const [height, setHeight] = useState(LINE_HEIGHT);
  const { bottom } = useSafeAreaInsets();

  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardWillHide', () => setTyping(false));

    return () => (show.remove(), hide.remove());
  }, []);

  const submit = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      return;
    }

    onSend(trimmed);
    onChange('');
  };

  return (
    <View style={[styles.wrap, { paddingBottom: typing ? space.s2 : Math.max(bottom, space.s2) }]}>
      <View style={styles.composer}>
        {above}
        <TextInput
          style={[styles.input, { height: Math.min(Math.max(height, LINE_HEIGHT), LINE_HEIGHT * MAX_LINES) }]}
          onContentSizeChange={(event) => setHeight(event.nativeEvent.contentSize.height)}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={color.text3}
          onSubmitEditing={submit}
          returnKeyType="send"
          submitBehavior="submit"
          multiline
        />
        <View style={styles.send}>
          <View style={styles.tools}>
            <Pressable style={styles.round} hitSlop={TOUCH_SLOP} onPress={onPlus} accessibilityRole="button" accessibilityLabel="Add context">
              <Plus size={16} color={color.text} />
            </Pressable>
            {tools}
          </View>
          <View style={styles.tools}>
            {working && (
              <Pressable style={styles.round} hitSlop={TOUCH_SLOP} onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop">
                <Square size={12} color={color.text} fill={color.text} />
              </Pressable>
            )}
            <Pressable style={[styles.round, styles.primary]} hitSlop={TOUCH_SLOP} onPress={submit} accessibilityRole="button" accessibilityLabel={working ? 'Queue message' : 'Send'}>
              <ArrowUp size={16} color={color.accentInk} />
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
  input: { padding: 0, outlineWidth: 0, color: color.text, fontSize: font.body, lineHeight: LINE_HEIGHT, minHeight: LINE_HEIGHT, maxHeight: LINE_HEIGHT * MAX_LINES },
  send: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s2 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  round: { width: ROUND_SIZE, height: ROUND_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { backgroundColor: color.primary }
});
