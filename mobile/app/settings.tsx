import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Reach } from '../src/account';
import { useApp } from '../src/app-state';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { PaywallView, showsEntry } from '../src/purchases/paywall';
import { agentNameOf } from '../src/state/ai-consent';
import { color, space, type } from '../src/theme';
import { LinkState, STATE_LINE } from '../src/transport/reconnect';
import { AgentsSheet } from '../src/ui/AgentsSheet';
import { Column } from '../src/layout';
import { Centered } from '../src/ui/Centered';
import { Screen } from '../src/ui/kit/Screen';
import { Row, Section, Tone } from '../src/ui/kit/Rows';
import { useAiConsent } from '../src/ui/use-ai-consent';

const NOTES: Record<Exclude<Reach, Reach.Ok>, string> = {
  [Reach.SignedOut]: 'Session expired, sign in again',
  [Reach.NoOrganization]: 'No workspace yet, create one on oh.feega.app',
  [Reach.Offline]: 'No network, account not loaded',
  [Reach.Unreachable]: 'Could not reach Feega, the request may be blocked',
  [Reach.ServerError]: 'Feega had an error, try again later'
};

const open = (url: string) => () => void Linking.openURL(url);

function Action({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return (
    <Pressable style={styles.action} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <Text style={styles.actionText}>{text}</Text>
    </Pressable>
  );
}

export default function Settings() {
  const { session, account, linked, demo, drop, signOut } = useApp();
  const router = useRouter();
  const { view } = useBilling();
  const known = account?.reach === Reach.Ok ? account.account : null;
  const [agents, setAgents] = useState(false);
  const consent = useAiConsent();
  const accountNote = account && !known ? NOTES[account.reach as Exclude<Reach, Reach.Ok>] : undefined;

  return (
    <Screen title="settings">
      <Centered width={Column.Form} style={styles.column}>
        <Section title="Account">
          <Row title={known?.name ?? session?.user.email ?? 'Demo'} note={known?.email ?? accountNote ?? (demo ? 'Sample chats, nothing is saved' : undefined)} />
          {known ? <Row title={known.org} value={known.role} label={`Workspace ${known.org}, ${known.role}`} /> : null}
        </Section>

        <Section title="Computers">
          {demo ? <Row title="Demo computer" note="Sample chats" /> : null}
          {linked.map((link) => (
            <Row
              key={link.id}
              title={link.label}
              note={link.note || STATE_LINE[link.state]}
              trail={<Action label={`${link.paired ? 'Remove' : 'Disconnect'} ${link.label}`} text={link.paired ? 'Remove' : 'Disconnect'} onPress={() => void drop(link.id)} />}
            />
          ))}
          {linked.length || demo ? <Row title="Agents" chevron onPress={() => setAgents(true)} /> : null}
          <Row title="Connect a computer" chevron onPress={() => router.push('/connect')} />
          <Row title="Paste a pairing link" chevron onPress={() => router.push({ pathname: '/connect', params: { paste: '1' } })} />
        </Section>

        {consent.granted.length ? (
          <Section title="Agents that receive your messages">
            {consent.granted.map((provider) => (
              <Row key={provider} title={agentNameOf(provider)} trail={<Action label={`Withdraw permission for ${agentNameOf(provider)}`} text="Withdraw" onPress={() => consent.withdraw(provider)} />} />
            ))}
          </Section>
        ) : null}

        {known && view === PaywallView.ManagedOnWeb ? (
          <Section title="Plan">
            <Row title="Credit plan" value="Managed on the web" />
          </Section>
        ) : null}
        {showsEntry(view) ? (
          <Section title="Plan">
            <Row title={view === PaywallView.ManagedInStore ? 'Your credit plan' : 'Credit plans'} chevron onPress={() => router.push('/paywall')} />
          </Section>
        ) : null}

        <Section title="Help">
          <Row title="Terms" chevron onPress={open(LEGAL.terms)} />
          <Row title="Privacy" chevron onPress={open(LEGAL.privacy)} />
          <Row title="Support" chevron onPress={open(LEGAL.support)} />
        </Section>

        <Section>
          <Row title={demo ? 'Leave the demo' : 'Sign out'} onPress={() => void signOut()} />
          {known ? <Row title="Delete account" tone={Tone.Danger} onPress={() => router.push('/delete-account')} /> : null}
        </Section>
      </Centered>
      {agents ? <AgentsSheet onClose={() => setAgents(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s8 },
  action: { minHeight: 44, justifyContent: 'center' },
  actionText: { ...type.label, color: color.text2 }
});
