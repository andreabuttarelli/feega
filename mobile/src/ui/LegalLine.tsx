import * as Linking from 'expo-linking';
import { StyleSheet, Text } from 'react-native';
import { LEGAL } from '../legal';
import { color, type } from '../theme';

const open = (url: string) => () => void Linking.openURL(url);

export function LegalLine() {
  return (
    <Text style={styles.line}>
      By continuing you agree to the{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={open(LEGAL.terms)}>Terms</Text> and the{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={open(LEGAL.privacy)}>{'Privacy\u00a0policy'}</Text>.
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { ...type.small, color: color.text3, textAlign: 'center' },
  link: { color: color.text2 }
});
