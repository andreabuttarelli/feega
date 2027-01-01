import { Search, X } from 'lucide-react-native';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { BAR_GAP, BAR_HEIGHT, BAR_MARGIN, FADE_HEIGHT } from '../state/float-bar';
import { TAP, color, face, font, space } from '../theme';
import { barLook } from './bar-look';

const GRADIENT_ID = 'bar-fade';
const FADE_PEAK = 0.96;
const FADE_KNEE = 0.5;
const FADE_BODY = 0.86;
const MAX_SCALE = 1.2;

type Props = {
  lead?: ReactNode;
  above?: ReactNode;
  onAbove: (height: number) => void;
  lift: number;
  value: string;
  onChange: (text: string) => void;
  onFocus: () => void;
  placeholder: string;
  autoFocus?: boolean;
};

export function BarFade({ lift, above = 0 }: { lift: number; above?: number }) {
  const height = BAR_HEIGHT + lift + BAR_GAP + FADE_HEIGHT + above;

  return (
    <Svg pointerEvents="none" style={styles.fade} width="100%" height={height}>
      <Defs>
        <LinearGradient id={GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color.panel} stopOpacity={0} />
          <Stop offset={FADE_KNEE} stopColor={color.panel} stopOpacity={FADE_BODY} />
          <Stop offset="1" stopColor={color.panel} stopOpacity={FADE_PEAK} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height={height} fill={`url(#${GRADIENT_ID})`} />
    </Svg>
  );
}

export function FloatingBar({ lead, above, onAbove, lift, value, onChange, onFocus, placeholder, autoFocus }: Props) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: lift }]}>
      <BarFade lift={lift} />
      <View pointerEvents="box-none" style={styles.above} onLayout={(event) => onAbove(event.nativeEvent.layout.height)}>
        {above}
      </View>
      <View pointerEvents="box-none" style={styles.row}>
        {lead}
        <Pressable style={styles.pill} onPress={() => input.current?.focus()} accessible={false}>
          <Search size={20} color={color.text2} />
          <TextInput
            ref={input}
            style={styles.input}
            maxFontSizeMultiplier={MAX_SCALE}
            value={value}
            onChangeText={onChange}
            onFocus={onFocus}
            autoFocus={autoFocus}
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  above: { gap: space.s2, paddingHorizontal: BAR_MARGIN },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingTop: space.s2, paddingHorizontal: BAR_MARGIN },
  pill: { ...barLook, flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s2, paddingLeft: space.s4 },
  input: { flex: 1, minWidth: 0, height: TAP, color: color.bright, fontFamily: face.body, fontSize: font.field, outlineStyle: 'none' as 'solid' },
  clear: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' }
});
