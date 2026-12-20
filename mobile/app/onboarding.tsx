import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { color, font, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';

const STEPS = [
  { title: 'Your agents, in your pocket', body: 'Chat with the agents that work on your project. Tap a preview to open the page full screen.' },
  { title: 'Swipe what they made', body: 'Agents leave proposals. Swipe right to apply, left to discard, up to ask again.' },
  { title: 'Connect your computer', body: 'Scan a code on your Wi-Fi, pick a computer you signed in on, or use Feega Cloud. Sign in first.' }
];

export default function Onboarding() {
  const { finishOnboarding } = useApp();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;

  return (
    <View style={styles.screen}>
      <View style={styles.dots}>
        {STEPS.map((_, index) => (
          <View key={index} style={[styles.dot, index === step && styles.dotOn]} />
        ))}
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{STEPS[step].title}</Text>
        <Text style={styles.body}>{STEPS[step].body}</Text>
      </View>
      <View style={styles.actions}>
        <Button label={last ? 'Sign in' : 'Next'} onPress={() => (last ? void finishOnboarding() : setStep(step + 1))} />
        <Button label="Skip" look={ButtonLook.Quiet} onPress={() => void finishOnboarding()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, padding: space.s6, paddingTop: 96, justifyContent: 'space-between', paddingBottom: 48 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 24, height: 4, borderRadius: 2, backgroundColor: color.divider },
  dotOn: { backgroundColor: color.text },
  copy: { gap: space.s3 },
  title: { color: color.text, fontSize: 32, fontWeight: '650' as never, letterSpacing: -0.6, lineHeight: 38 },
  body: { color: color.text2, fontSize: font.body + 2, lineHeight: 26 },
  actions: { gap: space.s2 }
});
