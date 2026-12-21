import { StyleSheet, Text, View } from 'react-native';
import { color, face } from '../theme';

const TONES = [color.primary, color.online];

const toneOf = (name: string): string => TONES[name.length % TONES.length];

type Props = { name: string; size?: number };

export function Avatar({ name, size = 28 }: Props) {
  return (
    <View style={[styles.dot, { width: size, height: size, borderRadius: size / 2, backgroundColor: toneOf(name) }]}>
      <Text style={[styles.letter, { fontSize: size * 0.45 }]}>{name.slice(0, 1)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { alignItems: 'center', justifyContent: 'center' },
  letter: { color: '#fff', fontFamily: face.strong }
});
