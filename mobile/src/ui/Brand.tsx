import { StyleSheet, Text, View } from 'react-native';
import { brand, face } from '../theme';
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
  word: { color: brand.ink, fontFamily: face.strong, fontSize: 30, letterSpacing: -1.2 }
});
