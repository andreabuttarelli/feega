import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { finish } from '../../src/auth/finish';
import { brand, face, space } from '../../src/theme';
import { Button, ButtonLook } from '../../src/ui/Button';

export default function AuthCallback() {
  const link = Linking.useURL();
  const router = useRouter();
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!link) {
      return;
    }

    finish(link).then((message) => (message ? setProblem(message) : router.replace('/connect')));
  }, [link]);

  return (
    <View style={styles.screen}>
      <Text style={styles.text}>{problem ?? 'signing you in…'}</Text>
      {problem ? <Button label="back to sign in" look={ButtonLook.Outline} onPress={() => router.replace('/')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.bg, alignItems: 'center', justifyContent: 'center', gap: space.s4, padding: space.s6 },
  text: { color: brand.ink, fontFamily: face.strong, fontSize: 19 }
});
