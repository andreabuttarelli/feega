import { StyleSheet, Text, View } from 'react-native';
import { color, face } from '../theme';
import { Mark } from './Mark';

const MARK_SIZE = 28;

export function Wordmark() {
  return (
    <View style={styles.row}>
      <Mark size={MARK_SIZE} />
      <Text style={styles.word}>feega</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { color: color.text, fontFamily: face.strong, fontSize: 24, letterSpacing: -0.8 }
});
