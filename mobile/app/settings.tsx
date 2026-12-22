import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Reach } from '../src/account';
import { useApp } from '../src/app-state';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { PaywallView, showsEntry } from '../src/purchases/paywall';
import { color, face, radius, space } from '../src/theme';
import { LinkState, STATE_LINE } from '../src/transport/reconnect';
import { Button, ButtonLook } from '../src/ui/Button';
import { Column } from '../src/layout';
import { inColumn } from '../src/ui/Centered';
import { AgentsSheet } from '../src/ui/AgentsSheet';
import { agentNameOf } from '../src/state/ai-consent';
import { useAiConsent } from '../src/ui/use-ai-consent';

const NOTES: Record<Exclude<Reach, Reach.Ok>, string> = {
  [Reach.SignedOut]: 'Session expired, sign in again',
  [Reach.NoOrganization]: 'No workspace yet, create one on oh.feega.app',
  [Reach.Offline]: 'No network, account not loaded',
  [Reach.Unreachable]: 'Could not reach Feega, the request may be blocked',
  [Reach.ServerError]: 'Feega had an error, try again later'
};

function Settings() {
  const { session, account, linked, demo, drop, signOut } = useApp();
  const router = useRouter();
  const { view } = useBilling();
  const known = account?.reach === Reach.Ok ? account.account : null;
  const [agents, setAgents] = useState(false);
  const consent = useAiConsent();

  return (
    <View style={styles.screen}>
      <View style={styles.block}>
        <Text style={styles.key}>Account</Text>
        <Text style={styles.value}>{known?.name ?? session?.user.email ?? 'demo'}</Text>
        {known ? <Text style={styles.key}>{known.email}</Text> : null}
        {account && !known ? <Text style={styles.key}>{NOTES[account.reach as Exclude<Reach, Reach.Ok>]}</Text> : null}
      </View>
      {known ? (
        <View style={styles.block}>
          <Text style={styles.key}>Workspace</Text>
          <Text style={styles.value}>{known.org}</Text>
          <Text style={styles.key}>{known.role}</Text>
        </View>
      ) : null}
      {known && view === PaywallView.ManagedOnWeb ? (
        <View style={styles.block}>
          <Text style={styles.key}>Credit plan</Text>
          <Text style={styles.value}>Managed on the web</Text>
        </View>
      ) : null}
      <View style={styles.block}>
        <Text style={styles.key}>Connected computers</Text>
        {demo ? <Text style={styles.value}>demo</Text> : null}
        {!demo && !linked.length ? <Text style={styles.value}>None yet</Text> : null}
        {linked.map((link) => (
          <View key={link.id} style={styles.row}>
            <View style={styles.name}>
              <Text style={styles.value}>{link.label}</Text>
              <Text style={link.state === LinkState.Connected ? styles.online : styles.offline}>{link.note || STATE_LINE[link.state]}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`${link.paired ? 'Remove' : 'Disconnect'} ${link.label}`} onPress={() => void drop(link.id)}>
              <Text style={styles.remove}>{link.paired ? 'Remove' : 'Disconnect'}</Text>
            </Pressable>
          </View>
        ))}
      </View>
      {consent.granted.length ? (
        <View style={styles.block}>
          <Text style={styles.key}>Agents allowed to receive your messages</Text>
          {consent.granted.map((provider) => (
            <View key={provider} style={styles.row}>
              <Text style={[styles.value, styles.name]}>{agentNameOf(provider)}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Withdraw permission for ${agentNameOf(provider)}`} onPress={() => consent.withdraw(provider)}>
                <Text style={styles.remove}>Withdraw</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {showsEntry(view) ? <Button label={view === PaywallView.ManagedInStore ? 'Your credit plan' : 'Credit plans'} look={ButtonLook.Quiet} onPress={() => router.push('/paywall')} /> : null}
      {linked.length || demo ? <Button label="Agents" look={ButtonLook.Quiet} onPress={() => setAgents(true)} /> : null}
      {agents ? <AgentsSheet onClose={() => setAgents(false)} /> : null}
      <Button label="Connect a computer" look={ButtonLook.Quiet} onPress={() => router.push('/connect')} />
      <Button label="Paste a pairing link" look={ButtonLook.Quiet} onPress={() => router.push({ pathname: '/connect', params: { paste: '1' } })} />
      <Button label={demo ? 'Leave the demo' : 'Sign out'} look={ButtonLook.Link} onPress={() => void signOut()} />
      {known ? <Button label="Delete account" look={ButtonLook.Link} onPress={() => router.push('/delete-account')} /> : null}
      <View style={styles.legal}>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL.terms)}>
          <Text style={styles.remove}>Terms</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL.privacy)}>
          <Text style={styles.remove}>Privacy</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL.support)}>
          <Text style={styles.remove}>Support</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, padding: space.s5, gap: space.s2 },
  block: { gap: 6, marginBottom: space.s3 },
  key: { color: color.text2, fontFamily: face.body, fontSize: 13 },
  value: { color: color.text, fontFamily: face.body, fontSize: 15 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: color.card, alignItems: 'center', borderRadius: radius.group, paddingVertical: space.s3, paddingHorizontal: 14 },
  name: { flex: 1, gap: 2 },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: space.s5, marginTop: space.s2 },
  online: { color: color.online, fontFamily: face.body, fontSize: 12 },
  offline: { color: color.statusInk, fontFamily: face.body, fontSize: 12 },
  remove: { color: color.text2, fontFamily: face.body, fontSize: 13 }
});

export default inColumn(Settings, Column.List);
