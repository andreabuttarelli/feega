import * as Linking from 'expo-linking';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LEGAL } from '../legal';
import { consentCopy, type RunsOn } from '../state/ai-consent';
import { color, face, font, prose, space } from '../theme';
import { Button, ButtonLook } from './Button';
import { Sheet } from './Sheet';

type Props = { provider: string; runsOn: RunsOn; onAllow: () => void; onDecline: () => void };

export function AiConsentSheet({ provider, runsOn, onAllow, onDecline }: Props) {
  const copy = consentCopy(provider, runsOn);

  return (
    <Sheet title={copy.title} onClose={onDecline}>
      <Text style={styles.body}>{copy.body}</Text>
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL.privacy)}>
        <Text style={styles.link}>Privacy policy</Text>
      </Pressable>
      <View style={styles.actions}>
        <Button label="Allow" look={ButtonLook.Primary} onPress={onAllow} />
        <Button label="Not now" look={ButtonLook.Secondary} onPress={onDecline} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space.s2 },
  body: { color: color.text2, fontFamily: face.body, ...prose(15), paddingBottom: space.s2 },
  link: { color: color.text, fontFamily: face.body, fontSize: font.body, textDecorationLine: 'underline', paddingBottom: space.s3 }
});
