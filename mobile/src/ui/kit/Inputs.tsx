import { Search, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { TAP, color, face, font, radius, space, type } from '../../theme';

const MAX_SCALE = 1.2;
const FIELD_HEIGHT = TAP + space.s1;
const SWITCH_MS = 150;
const TRACK_W = 48;
const TRACK_H = 28;
const THUMB = 22;
const THUMB_INSET = (TRACK_H - THUMB) / 2;

export function Field(props: TextInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      {...props}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.field, focused && styles.focused, props.style]}
      placeholderTextColor={color.text3}
      maxFontSizeMultiplier={MAX_SCALE}
    />
  );
}

type SearchProps = { value: string; onChange: (text: string) => void; placeholder: string; onFocus?: () => void };

export function SearchField({ value, onChange, placeholder, onFocus }: SearchProps) {
  return (
    <View style={styles.search}>
      <Search size={16} color={color.text3} />
      <TextInput
        style={styles.searchInput}
        maxFontSizeMultiplier={MAX_SCALE}
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={color.text3}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={placeholder}
      />
      {value !== '' ? (
        <Pressable style={styles.clear} onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear search">
          <X size={16} color={color.text2} />
        </Pressable>
      ) : null}
    </View>
  );
}

type SwitchProps = { value: boolean; onChange: (next: boolean) => void; label: string };

export function Switch({ value, onChange, label }: SwitchProps) {
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(position, { toValue: value ? 1 : 0, duration: SWITCH_MS, useNativeDriver: true }).start();
  }, [value, position]);

  const travel = position.interpolate({ inputRange: [0, 1], outputRange: [THUMB_INSET, TRACK_W - THUMB - THUMB_INSET] });

  return (
    <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} hitSlop={space.s2}>
      <View style={[styles.track, value && styles.on]}>
        <Animated.View style={[styles.thumb, { transform: [{ translateX: travel }] }]} />
      </View>
    </Pressable>
  );
}

export function FieldLabel({ text }: { text: string }) {
  return <Text style={styles.label}>{text}</Text>;
}

const FIELD_TEXT = { color: color.text, fontFamily: face.body, fontSize: font.field, outlineStyle: 'none' as 'solid' } as const;

const styles = StyleSheet.create({
  field: { ...FIELD_TEXT, minHeight: FIELD_HEIGHT, borderRadius: radius.md, backgroundColor: color.input, paddingHorizontal: space.s4, borderWidth: 1, borderColor: color.fieldBorder },
  focused: { borderColor: color.accent },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: FIELD_HEIGHT, paddingLeft: space.s3, borderRadius: radius.md, backgroundColor: color.input },
  searchInput: { ...FIELD_TEXT, flex: 1, minHeight: FIELD_HEIGHT },
  clear: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  track: { width: TRACK_W, height: TRACK_H, borderRadius: radius.full, backgroundColor: color.lineStrong, justifyContent: 'center' },
  on: { backgroundColor: color.primary },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.full, backgroundColor: color.primaryInk },
  label: { ...type.small, color: color.text3 }
});
