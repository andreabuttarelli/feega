import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { color, font, radius, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';

export default function Settings() {
  const { session, linked, demo, drop, signOut } = useApp();
  const router = useRouter();

  return (
    <View style={styles.screen}>
      <View style={styles.block}>
        <Text style={styles.key}>Account</Text>
        <Text style={styles.value}>{session?.user.email ?? 'Demo'}</Text>
      </View>
      <View style={styles.block}>
        <Text style={styles.key}>Connected computers</Text>
        {demo ? <Text style={styles.value}>Demo</Text> : null}
        {!demo && !linked.length ? <Text style={styles.value}>Nothing</Text> : null}
        {linked.map((link) => (
          <View key={link.id} style={styles.row}>
            <Text style={styles.value}>{link.label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Disconnect ${link.label}`} onPress={() => void drop(link.id)}>
              <Text style={styles.remove}>Disconnect</Text>
            </Pressable>
          </View>
        ))}
      </View>
      <Button label="Connect a computer" look={ButtonLook.Quiet} onPress={() => router.push('/connect')} />
      <Button label={demo ? 'Leave the demo' : 'Sign out'} look={ButtonLook.Quiet} onPress={() => void signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, padding: space.s6, gap: space.s3 },
  block: { gap: 6, marginBottom: space.s3 },
  key: { color: color.text2, fontSize: font.md },
  value: { color: color.text, fontSize: font.body },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: color.input, borderRadius: radius.md, padding: space.s3 },
  remove: { color: color.orange, fontSize: font.md }
});
