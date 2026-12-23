import { StyleSheet, Text, View } from 'react-native';
import { color, radius, space, type } from '../theme';

export type Step = { when: string; what: string; now?: boolean };

const DOT = 8;

export function Timeline({ steps }: { steps: Step[] }) {
  return (
    <View style={styles.list}>
      {steps.map((step) => (
        <View key={step.when} style={styles.step}>
          <View style={[styles.dot, step.now && styles.now]} />
          <Text style={styles.text}>
            <Text style={styles.when}>{step.when}: </Text>
            {step.what}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.s3 },
  step: { flexDirection: 'row', gap: space.s3 },
  dot: { width: DOT, height: DOT, marginTop: space.s2, borderRadius: radius.full, backgroundColor: color.lineStrong },
  now: { backgroundColor: color.primary },
  text: { ...type.body, flex: 1 },
  when: { ...type.body, color: color.bright }
});
