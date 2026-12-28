import { StyleSheet, Text, View } from 'react-native';
import type { Brief } from '../transport/types';
import { color, space, type } from '../theme';

type Props = { brief: Brief; lines?: number; maxScale?: number };

export function BriefFacts({ brief, lines, maxScale }: Props) {
  const facts = [
    { label: 'If you say yes', text: brief.onYes },
    { label: 'What changes', text: brief.consequences }
  ];

  return (
    <View style={styles.facts}>
      {facts.map(({ label, text }) => (
        <View key={label} style={styles.fact}>
          <Text style={styles.label} maxFontSizeMultiplier={maxScale}>{label}</Text>
          <Text style={styles.text} numberOfLines={lines} maxFontSizeMultiplier={maxScale}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { flexShrink: 1, overflow: 'hidden', gap: space.s3 },
  fact: { gap: space.s1 },
  label: { ...type.small, color: color.text2 },
  text: { ...type.body, color: color.bright }
});
