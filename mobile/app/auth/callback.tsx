import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { linkOf } from '../../src/auth/callback-link';
import { finish } from '../../src/auth/finish';
import { color, face, font, space } from '../../src/theme';
import { Button, ButtonLook } from '../../src/ui/Button';

export default function AuthCallback() {
  const params = useLocalSearchParams();
  const link = linkOf(params, Linking.useURL());
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!link) {
      return;
    }

    finish(link).then((message) => (message ? setProblem(message) : router.replace('/')));
  }, [link]);

  return (
    <View style={styles.screen}>
      <Text style={styles.text}>{problem ?? 'signing you in…'}</Text>
      {problem ? <Button label="Back to sign in" look={ButtonLook.Secondary} onPress={() => router.replace('/')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, alignItems: 'center', justifyContent: 'center', gap: space.s4, padding: space.s6 },
  text: { color: color.text, fontFamily: face.strong, fontSize: font.body }
});
