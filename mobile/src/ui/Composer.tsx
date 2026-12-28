import { ArrowUp, Plus, Square } from 'lucide-react-native';
import { useEffect, useState, type ComponentRef, type Ref } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, face, font, radius, space } from '../theme';

const ROUND_SIZE = 36;
const TAP_SLOP = 4;
const LINE_HEIGHT = 22.5;
const MAX_LINES = 6;

export enum Delivery {
  Cleared = 'cleared',
  Kept = 'kept'
}

export enum Inset {
  Safe = 'safe',
  None = 'none'
}

type Props = {
  value: string;
  onChange: (text: string) => void;
  bar?: React.ReactNode;
  above?: React.ReactNode;
  tools?: React.ReactNode;
  onSend: (text: string) => unknown;
  onStop?: () => void;
  onPlus?: () => void;
  working?: boolean;
  placeholder?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  inset?: Inset;
};

export function Composer({ value, onChange, bar, above, tools, onSend, onStop, onPlus, working = false, placeholder = 'Message the agent', inputRef, inset = Inset.Safe }: Props) {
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

    if (onSend(trimmed) === Delivery.Kept) {
      return;
    }

    onChange('');
  };

  return (
    <View style={[styles.wrap, { paddingBottom: typing || inset === Inset.None ? space.s2 : Math.max(bottom, space.s2) }]}>
      {bar}
      <View style={styles.composer}>
        {above}
        <TextInput
          ref={inputRef}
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
            <Pressable style={styles.round} hitSlop={TAP_SLOP} onPress={onPlus} accessibilityRole="button" accessibilityLabel="Add context">
              <Plus size={18} color={color.text} />
            </Pressable>
            {tools}
          </View>
          <View style={styles.tools}>
            {working && (
              <Pressable style={styles.round} hitSlop={TAP_SLOP} onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop">
                <Square size={14} color={color.text} fill={color.text} />
              </Pressable>
            )}
            <Pressable style={[styles.round, styles.primary]} hitSlop={TAP_SLOP} onPress={submit} accessibilityRole="button" accessibilityLabel={working ? 'Queue message' : 'Send'}>
              <ArrowUp size={18} color={color.accentInk} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.gutter, paddingTop: space.s2, backgroundColor: color.panel },
  composer: { gap: space.s2, padding: space.s3, borderWidth: 1, borderColor: color.fieldBorder, borderRadius: radius.lg, backgroundColor: color.input },
  input: { padding: 0, outlineWidth: 0, color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: LINE_HEIGHT, minHeight: LINE_HEIGHT, maxHeight: LINE_HEIGHT * MAX_LINES },
  send: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s2 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  round: { width: ROUND_SIZE, height: ROUND_SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { backgroundColor: color.primary }
});
