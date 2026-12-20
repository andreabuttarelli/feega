import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Reach } from '../src/account';
import { useApp } from '../src/app-state';
import { useBilling } from '../src/purchases/billing';
import { brand, face, radius, space } from '../src/theme';
import { Recovery } from '../src/transport/reconnect';
import { Button, ButtonLook } from '../src/ui/Button';
import { Column } from '../src/layout';
import { inColumn } from '../src/ui/Centered';

const NOTES: Record<Exclude<Reach, Reach.Ok>, string> = {
  [Reach.SignedOut]: 'session expired, sign in again',
  [Reach.NoOrganization]: 'no workspace yet, create one on oh.feega.app',
  [Reach.Offline]: 'no network, account not loaded',
  [Reach.Unreachable]: 'could not reach feega, the request may be blocked',
  [Reach.ServerError]: 'feega had an error, try again later'
};

const OFFLINE_NOTE: Record<Recovery, string> = {
  [Recovery.Retry]: 'offline, reconnecting',
  [Recovery.Repair]: 'offline, pair again'
};

function Settings() {
  const { session, account, linked, demo, drop, signOut } = useApp();
  const router = useRouter();
  const { entitlement } = useBilling();
  const known = account?.reach === Reach.Ok ? account.account : null;

  return (
    <View style={styles.screen}>
      <View style={styles.block}>
        <Text style={styles.key}>account</Text>
        <Text style={styles.value}>{known?.name ?? session?.user.email ?? 'demo'}</Text>
        {known ? <Text style={styles.key}>{known.email}</Text> : null}
        {account && !known ? <Text style={styles.key}>{NOTES[account.reach as Exclude<Reach, Reach.Ok>]}</Text> : null}
      </View>
      {known ? (
        <View style={styles.block}>
          <Text style={styles.key}>workspace</Text>
          <Text style={styles.value}>{known.org}</Text>
          <Text style={styles.key}>{known.role}</Text>
        </View>
      ) : null}
      {known ? (
        <View style={styles.block}>
          <Text style={styles.key}>plan</Text>
          <Text style={styles.value}>{entitlement?.pro ? 'pro' : 'free'}</Text>
        </View>
      ) : null}
      <View style={styles.block}>
        <Text style={styles.key}>connected computers</Text>
        {demo ? <Text style={styles.value}>demo</Text> : null}
        {!demo && !linked.length ? <Text style={styles.value}>nothing</Text> : null}
        {linked.map((link) => (
          <View key={link.id} style={styles.row}>
            <View style={styles.name}>
              <Text style={styles.value}>{link.label}</Text>
              {link.online ? null : <Text style={styles.offline}>{OFFLINE_NOTE[link.recovery]}</Text>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Disconnect ${link.label}`} onPress={() => void drop(link.id)}>
              <Text style={styles.remove}>disconnect</Text>
            </Pressable>
          </View>
        ))}
      </View>
      {known && !entitlement?.pro ? <Button label="upgrade" look={ButtonLook.Orange} onPress={() => router.push('/paywall')} /> : null}
      {known && entitlement?.pro ? <Button label="manage your plan" look={ButtonLook.Outline} onPress={() => router.push('/paywall')} /> : null}
      <Button label="connect a computer" look={ButtonLook.Orange} onPress={() => router.push('/connect')} />
      <Button label="paste a pairing link" look={ButtonLook.Outline} onPress={() => router.push({ pathname: '/connect', params: { paste: '1' } })} />
      <Button label={demo ? 'leave the demo' : 'sign out'} look={ButtonLook.Outline} onPress={() => void signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.bg, padding: space.s6, gap: space.s3 },
  block: { gap: 6, marginBottom: space.s3 },
  key: { color: brand.ink3, fontFamily: face.body, fontSize: 15 },
  value: { color: brand.ink, fontFamily: face.strong, fontSize: 19, letterSpacing: -0.3 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: brand.card, borderWidth: 1, borderColor: brand.line, borderRadius: radius.card, padding: space.s4 },
  name: { flex: 1, gap: 2 },
  offline: { color: brand.accent, fontFamily: face.body, fontSize: 14 },
  remove: { color: brand.accent, fontFamily: face.strong, fontSize: 15 }
});

export default inColumn(Settings, Column.List);
