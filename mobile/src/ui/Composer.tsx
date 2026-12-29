import { ArrowUp, Square } from 'lucide-react-native';
import { useEffect, useState, type ComponentRef, type Ref } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { PROMPT_PLACEHOLDER } from '../../../packages/chat-mirror/src/prompt';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dot } from '../state/feego-dot';
import { color, face, font, radius, space } from '../theme';
import { AgentFace } from './AgentFace';
import { FeegoFace } from './FeegoFace';
import type { Speaker } from '../state/speaker';

const KNOB = 44;
const PILL = 52;
const FACE = 32;
const DOT = 8;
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
  above?: React.ReactNode;
  dot?: Dot;
  onFace: () => void;
  onSend: (text: string) => unknown;
  onStop?: () => void;
  working?: boolean;
  placeholder?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  inset?: Inset;
  speaker?: Speaker;
};

export function Composer({ value, onChange, above, dot = Dot.None, onFace, onSend, onStop, working = false, placeholder, inputRef, inset = Inset.Safe, speaker }: Props) {
  const name = speaker?.name ?? 'Feego';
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
      <View style={styles.pill}>
        {above}
        <View style={styles.row}>
          <Pressable style={styles.face} onPress={onFace} accessibilityRole="button" accessibilityLabel={dot === Dot.Shown ? `${name} menu, needs a look` : `${name} menu`}>
            {speaker ? <AgentFace look={speaker.look} size={FACE} /> : <FeegoFace size={FACE} />}
            {dot === Dot.Shown ? <View style={styles.dot} /> : null}
          </Pressable>
          <TextInput
            ref={inputRef}
            style={[styles.input, { height: Math.min(Math.max(height, LINE_HEIGHT), LINE_HEIGHT * MAX_LINES) }]}
            onContentSizeChange={(event) => setHeight(event.nativeEvent.contentSize.height)}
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
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.gutter, paddingTop: space.s2, backgroundColor: color.panel },
  pill: { minHeight: PILL, justifyContent: 'center', paddingHorizontal: space.s1, borderRadius: PILL / 2, backgroundColor: color.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s1 },
  face: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: space.s2, right: space.s2, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.statusInk },
  input: { flex: 1, minWidth: 0, padding: 0, outlineWidth: 0, outlineStyle: 'none' as 'solid', color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: LINE_HEIGHT, minHeight: LINE_HEIGHT, maxHeight: LINE_HEIGHT * MAX_LINES },
  round: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { backgroundColor: color.primary },
  quiet: { backgroundColor: color.inputHover }
});
