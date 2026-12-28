import { Search, X } from 'lucide-react-native';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { BAR_GAP, BAR_HEIGHT, BAR_MARGIN, FADE_HEIGHT, barLift } from '../state/float-bar';
import { TAP, color, face, font, space } from '../theme';
import { barLook } from './bar-look';
import { Edge, useRoom } from './use-room';

const GRADIENT_ID = 'bar-fade';
const FADE_PEAK = 0.9;
const MAX_SCALE = 1.2;

type Props = {
  lead?: ReactNode;
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  ground?: string;
  edge?: Edge;
};

function Fade({ height, ground }: { height: number; ground: string }) {
  return (
    <Svg pointerEvents="none" style={styles.fade} width="100%" height={height}>
      <Defs>
        <LinearGradient id={GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={ground} stopOpacity={0} />
          <Stop offset="1" stopColor={ground} stopOpacity={FADE_PEAK} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill={`url(#${GRADIENT_ID})`} />
    </Svg>
  );
}

export function FloatingBar({ lead, value, onChange, placeholder, ground = color.panel, edge = Edge.Screen }: Props) {
  const room = useRoom(edge);
  const [focused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const lift = barLift(room);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: 0, paddingBottom: lift }]}>
      <Fade height={BAR_HEIGHT + lift + BAR_GAP + FADE_HEIGHT} ground={ground} />
      <View pointerEvents="box-none" style={styles.row}>
        {focused ? null : lead}
        <Pressable style={styles.pill} onPress={() => input.current?.focus()} accessible={false}>
          <Search size={20} color={color.text2} />
          <TextInput
            ref={input}
            style={styles.input}
            maxFontSizeMultiplier={MAX_SCALE}
            value={value}
            onChangeText={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            placeholderTextColor={color.text3}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={placeholder}
          />
          {value !== '' ? (
            <Pressable style={styles.clear} onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear search">
              <X size={18} color={color.text2} />
            </Pressable>
          ) : null}
        </Pressable>
        {focused ? (
          <Pressable style={styles.cancel} onPress={() => input.current?.blur()} accessibilityRole="button" accessibilityLabel="Cancel search">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, justifyContent: 'flex-end' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingHorizontal: BAR_MARGIN },
  pill: { ...barLook, flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingLeft: space.s4 },
  input: { flex: 1, height: BAR_HEIGHT, color: color.bright, fontFamily: face.body, fontSize: font.field, outlineStyle: 'none' as 'solid' },
  clear: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  cancel: { minHeight: TAP, justifyContent: 'center' },
  cancelText: { color: color.bright, fontFamily: face.strong, fontSize: font.body }
});
