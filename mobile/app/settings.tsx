import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { color, font, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';

export default function Settings() {
  const { session, label, leave, signOut } = useApp();
  const router = useRouter();

  return (
    <View style={styles.screen}>
      <View style={styles.block}>
        <Text style={styles.key}>Account</Text>
        <Text style={styles.value}>{session?.user.email ?? 'Signed in'}</Text>
      </View>
      <View style={styles.block}>
        <Text style={styles.key}>Connected to</Text>
        <Text style={styles.value}>{label || 'Nothing'}</Text>
      </View>
      <Button label="Switch connection" look={ButtonLook.Quiet} onPress={() => void leave().then(() => router.replace('/connect'))} />
      <Button label="Sign out" look={ButtonLook.Quiet} onPress={() => void signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, padding: space.s6, gap: space.s3 },
  block: { gap: 4, marginBottom: space.s3 },
  key: { color: color.text2, fontSize: font.md },
  value: { color: color.text, fontSize: font.body }
});
