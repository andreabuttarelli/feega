import { StyleSheet, Text, View } from 'react-native';
import { color, space, type } from '../theme';

const FAILED = 'This page did not load. Check that it is running on your computer.';

export const PageFailed = () => (
  <View style={styles.failed} pointerEvents="none">
    <Text style={styles.text} accessibilityRole="alert">{FAILED}</Text>
  </View>
);

const styles = StyleSheet.create({
  failed: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: space.s6, backgroundColor: color.tile },
  text: { ...type.small, color: color.text2, textAlign: 'center' }
});
