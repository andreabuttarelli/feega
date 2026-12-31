import { ArrowUp, Plus, Square } from 'lucide-react-native';
import { useEffect, useState, type ComponentRef, type Ref } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { PROMPT_PLACEHOLDER } from '../../../packages/chat-mirror/src/prompt';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dot } from '../state/feego-dot';
import { color, face, font, radius, space } from '../theme';

const KNOB = 44;
const PILL = 52;
const DOT = 8;
const LINE_HEIGHT = 22.5;
const MAX_LINES = 6;
const TEXT_INSET = (KNOB - LINE_HEIGHT) / 2;
const KNOB_ROOM = KNOB + space.s1;
const ONE_LINE = LINE_HEIGHT * 1.5;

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
  above?: React.ReactNode;
  dot?: Dot;
  onAdd: () => void;
  onSend: (text: string) => unknown;
  onStop?: () => void;
  working?: boolean;
  placeholder?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  inset?: Inset;
};

export function Composer({ value, onChange, above, dot = Dot.None, onAdd, onSend, onStop, working = false, placeholder, inputRef, inset = Inset.Safe }: Props) {
  const [typing, setTyping] = useState(false);
  const [height, setHeight] = useState(LINE_HEIGHT);
  const [tall, setTall] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const wrapped = tall && value !== '';

  const measured = (next: number) => {
    setHeight(next);
    setTall((was) => (was && value !== '') || next > ONE_LINE);
  };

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
      <View style={styles.pill}>
        {above}
        <View>
          <Pressable style={[styles.round, styles.add]} onPress={onAdd} accessibilityRole="button" accessibilityLabel={dot === Dot.Shown ? 'Add, needs a look' : 'Add'}>
            <Plus size={20} color={color.text} />
            {dot === Dot.Shown ? <View style={styles.dot} /> : null}
          </Pressable>
          <TextInput
            ref={inputRef}
            style={[styles.input, wrapped ? styles.above : { marginLeft: KNOB_ROOM, marginRight: working ? KNOB_ROOM * 2 : KNOB_ROOM }, { height: Math.min(Math.max(height, LINE_HEIGHT), LINE_HEIGHT * MAX_LINES) }]}
            onContentSizeChange={(event) => measured(event.nativeEvent.contentSize.height)}
            value={value}
            onChangeText={onChange}
            placeholder={placeholder ?? PROMPT_PLACEHOLDER}
            placeholderTextColor={color.text3}
            onSubmitEditing={submit}
            returnKeyType="send"
            submitBehavior="submit"
            accessibilityLabel="Message"
            multiline
          />
          <View style={styles.end}>
            {working && (
              <Pressable style={styles.round} onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop">
                <Square size={14} color={color.text} fill={color.text} />
              </Pressable>
            )}
            <Pressable style={[styles.round, value.trim() === '' ? styles.quiet : styles.primary]} onPress={submit} accessibilityRole="button" accessibilityLabel={working ? 'Queue message' : 'Send'}>
              <ArrowUp size={18} color={value.trim() === '' ? color.text3 : color.accentInk} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.gutter, paddingTop: space.s2, backgroundColor: color.panel },
  pill: { minHeight: PILL, justifyContent: 'center', padding: space.s1, borderRadius: PILL / 2, backgroundColor: color.card },
  add: { position: 'absolute', left: 0, bottom: 0 },
  end: { position: 'absolute', right: 0, bottom: 0, flexDirection: 'row', gap: space.s1 },
  above: { marginHorizontal: space.s4, marginBottom: KNOB_ROOM },
  dot: { position: 'absolute', top: space.s2, right: space.s2, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.statusInk },
  input: { padding: 0, marginVertical: TEXT_INSET, outlineWidth: 0, outlineStyle: 'none' as 'solid', color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: LINE_HEIGHT, minHeight: LINE_HEIGHT, maxHeight: LINE_HEIGHT * MAX_LINES },
  round: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { backgroundColor: color.primary },
  quiet: { backgroundColor: color.inputHover }
});
