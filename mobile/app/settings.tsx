import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { PushSettings } from '../../packages/share-protocol/src/push';
import { phoneLink } from '../src/transport/link-log';
import { Reach } from '../src/account';
import { useApp } from '../src/app-state';
import { LEGAL } from '../src/legal';
import { SwitchState } from '../src/notify/device-registry';
import { phonePush } from '../src/notify/phone-push';
import { useBilling } from '../src/purchases/billing';
import { PaywallView, showsEntry } from '../src/purchases/paywall';
import { useSpace } from '../src/cloud/use-space';
import { agentNameOf } from '../src/state/ai-consent';
import { color, space, type } from '../src/theme';
import { LinkState, STATE_LINE } from '../src/transport/reconnect';
import { AgentsSheet } from '../src/ui/AgentsSheet';
import { Column } from '../src/layout';
import { Centered } from '../src/ui/Centered';
import { Switch } from '../src/ui/kit/Inputs';
import { Screen } from '../src/ui/kit/Screen';
import { Row, Section, Tone } from '../src/ui/kit/Rows';
import { useAiConsent } from '../src/ui/use-ai-consent';
import { usePushDevice } from '../src/ui/use-push';
import { UpdatePhase, useUpdate } from '../src/update/use-update';

const NOTES: Record<Exclude<Reach, Reach.Ok>, string> = {
  [Reach.SignedOut]: 'Session expired, sign in again',
  [Reach.NoOrganization]: 'No workspace yet, create one on oh.feega.app',
  [Reach.Offline]: 'No network, account not loaded',
  [Reach.Unreachable]: 'Could not reach Feega, the request may be blocked',
  [Reach.ServerError]: 'Feega had an error, try again later'
};

const UPDATE_NOTES: Record<UpdatePhase, string> = {
  [UpdatePhase.Idle]: 'Up to date',
  [UpdatePhase.Waiting]: 'New version found, it downloads on Wi-Fi',
  [UpdatePhase.Ready]: 'New version ready. Feega closes for a moment, then open it again.'
};

const NOTICE_ROWS: { key: keyof PushSettings; title: string }[] = [
  { key: 'answers', title: 'Needs your answer' },
  { key: 'finished', title: 'Finished' },
  { key: 'proposals', title: 'New proposals' },
  { key: 'hideTitle', title: 'Hide chat titles' }
];

const open = (url: string) => () => void Linking.openURL(url);

function Action({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  return (
    <Pressable style={styles.action} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <Text style={styles.actionText}>{text}</Text>
    </Pressable>
  );
}

export default function Settings() {
  const { session, account, linked, drop, signOut } = useApp();
  const router = useRouter();
  const { view } = useBilling();
  const { space } = useSpace();
  const update = useUpdate();
  const known = account?.reach === Reach.Ok ? account.account : null;
  const [agents, setAgents] = useState(false);
  const consent = useAiConsent();
  const device = usePushDevice();
  const accountNote = account && !known ? NOTES[account.reach as Exclude<Reach, Reach.Ok>] : undefined;
  const build = Constants.platform?.ios?.buildNumber;
  const appVersion = [Constants.expoConfig?.version ?? '', build ? `(${build})` : ''].filter(Boolean).join(' ');
  const updateReady = update.phase === UpdatePhase.Ready;
  const updateNote = update.checked ? UPDATE_NOTES[update.phase] : undefined;

  return (
    <Screen title="settings">
      <Centered width={Column.Form} style={styles.column}>
        <Section title="Account">
          <Row title={known?.name ?? session?.user.email ?? 'Signed out'} note={known?.email ?? accountNote} />
          {known ? <Row title={known.org} value={known.role} label={`Workspace ${known.org}, ${known.role}`} /> : null}
        </Section>

        <Section title="Where Feega runs">
          {linked.map((link) => (
            <Row
              key={link.id}
              title={link.label}
              note={link.note || STATE_LINE[link.state]}
              trail={<Action label={`${link.paired ? 'Remove' : 'Disconnect'} ${link.label}`} text={link.paired ? 'Remove' : 'Disconnect'} onPress={() => void drop(link.id)} />}
            />
          ))}
          {linked.length ? <Row title="Agents" chevron onPress={() => setAgents(true)} /> : null}
          <Row title="Add a place to run" note="Feega Cloud or your own computer" chevron onPress={() => router.push('/connect')} />
        </Section>

        {device ? (
          <Section title="Notifications">
            {NOTICE_ROWS.map((row) => (
              <Row
                key={row.key}
                title={row.title}
                trail={
                  <Switch
                    value={device.settings[row.key]}
                    onChange={(next) => void phonePush.setSetting(row.key, next ? SwitchState.On : SwitchState.Off)}
                    label={row.title}
                  />
                }
              />
            ))}
          </Section>
        ) : null}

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
          <Row title="Terms of Use (EULA)" chevron onPress={open(LEGAL.eula)} />
          <Row title="Privacy" chevron onPress={open(LEGAL.privacy)} />
          <Row title="Support" chevron onPress={open(LEGAL.support)} />
        </Section>

        {update.enabled ? (
          <Section title="Feega">
            <Row
              title={`Version ${appVersion}`}
              note={updateNote}
              trail={updateReady ? <Action label="Update Feega" text="Update" onPress={update.install} /> : undefined}
            />
          </Section>
        ) : null}

        <Section title="Connection">
          <Row title="Copy connection log" note={phoneLink.lines().at(-1)?.slice(LOG_TIME_CHARS) ?? 'Nothing yet'} onPress={() => void Clipboard.setStringAsync([`Feega ${appVersion}`, ...phoneLink.lines()].join('\n'))} />
        </Section>

        <Section>
          <Row title={'Sign out'} onPress={() => void signOut()} />
          {known ? <Row title="Delete account" tone={Tone.Danger} onPress={() => router.push('/delete-account')} /> : null}
        </Section>
      </Centered>
      {agents ? <AgentsSheet onClose={() => setAgents(false)} /> : null}
    </Screen>
  );
}

const LOG_TIME_CHARS = 25;

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s8 },
  action: { minHeight: 44, justifyContent: 'center' },
  actionText: { ...type.label, color: color.text2 }
});
