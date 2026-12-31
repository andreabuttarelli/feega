import { ArrowUp, Plus, Square } from 'lucide-react-native';
import { useEffect, useState, type ComponentRef, type Ref } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { PROMPT_PLACEHOLDER } from '../../../packages/chat-mirror/src/prompt';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dot } from '../state/feego-dot';
import { TAP, color, face, font, radius, space } from '../theme';

const KNOB = 32;
const REACH = (TAP - KNOB) / 2;
const PILL = 52;
const INSET = (PILL - KNOB) / 2;
const DOT = 8;
const LINE_HEIGHT = 22.5;
const MAX_LINES = 6;
const IOS_LINE_GAP = 6;
const LINE_GAP = Platform.OS === 'ios' ? IOS_LINE_GAP : 0;
const LINE_END = '\u200b';
const LETTERS_HEIGHT = 16.5;
const LETTERS_LOW = Platform.OS === 'ios' ? (LINE_HEIGHT - LETTERS_HEIGHT) / 2 : 0;
const KNOB_ROOM = KNOB + space.s2;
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
  const [lines, setLines] = useState(1);
  const [tall, setTall] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const wrapped = tall && value !== '';
  const room = wrapped ? null : { marginLeft: KNOB_ROOM, marginRight: working ? KNOB_ROOM * 2 : KNOB_ROOM };

  const measured = (next: number) => {
    setLines(Math.min(Math.max(Math.round(next / LINE_HEIGHT), 1), MAX_LINES));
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
        <View style={wrapped ? styles.stacked : styles.line}>
          <Pressable hitSlop={REACH} style={[styles.round, styles.add]} onPress={onAdd} accessibilityRole="button" accessibilityLabel={dot === Dot.Shown ? 'Add, needs a look' : 'Add'}>
            <Plus size={18} color={color.text} />
            {dot === Dot.Shown ? <View style={styles.dot} /> : null}
          </Pressable>
          <Text style={[styles.letters, styles.ruler, room]} onLayout={(event) => measured(event.nativeEvent.layout.height)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {value + LINE_END}
          </Text>
          <TextInput
            ref={inputRef}
            style={[styles.letters, styles.input, room, !wrapped && styles.centred, { height: LINE_HEIGHT * lines + LINE_GAP * (lines - 1) }]}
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
              <Pressable hitSlop={REACH} style={styles.round} onPress={onStop} accessibilityRole="button" accessibilityLabel="Stop">
                <Square size={12} color={color.text} fill={color.text} />
              </Pressable>
            )}
            <Pressable hitSlop={REACH} style={[styles.round, value.trim() === '' ? styles.quiet : styles.primary]} onPress={submit} accessibilityRole="button" accessibilityLabel={working ? 'Queue message' : 'Send'}>
              <ArrowUp size={17} color={value.trim() === '' ? color.text3 : color.accentInk} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.gutter, paddingTop: space.s2, backgroundColor: color.panel },
  pill: { minHeight: PILL, justifyContent: 'center', padding: INSET, borderRadius: PILL / 2, backgroundColor: color.card },
  add: { position: 'absolute', left: 0, bottom: 0 },
  end: { position: 'absolute', right: 0, bottom: 0, flexDirection: 'row', gap: space.s2 },
  line: { minHeight: KNOB, justifyContent: 'center' },
  centred: { top: -LETTERS_LOW },
  stacked: { paddingTop: space.s1, paddingBottom: KNOB_ROOM },
  dot: { position: 'absolute', top: space.s1, right: space.s1, width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.statusInk },
  letters: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: LINE_HEIGHT },
  ruler: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, pointerEvents: 'none' },
  input: { padding: 0, outlineWidth: 0, outlineStyle: 'none' as 'solid' },
  round: { width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { backgroundColor: color.primary },
  quiet: { backgroundColor: color.inputHover }
});
