import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { Result, openCloud, realClock } from '../cloud/open';
import type { Space } from '../cloud/personal';
import { seenPlans } from '../state/cloud-agent';
import { color, face, font, radius, space, type } from '../theme';
import { PlanAct, PlanState, type PlanProvider, type PlanRow, type Transport } from '../transport/types';
import { Button, ButtonLook } from './Button';
import { Sheet, SheetSize, TitleCase } from './Sheet';
import { SheetGroup, SheetNote, SheetRow } from './SheetRow';
import { AccountMode, accountView, canCancel, safeHttps, unfinished, type AccountView } from './account-view';
import { Field } from './kit/Inputs';

enum SheetPhase {
  Opening = 'opening',
  Ready = 'ready',
  Failed = 'failed'
}

const OPEN_FAILED = 'Could not open Feega Cloud right now.';
const NO_ACCOUNTS = 'No accounts are available right now.';
const NOT_HERE_YET = 'This one is not available for your account yet.';
const GETTING_READY = 'Getting ready';
const FIRST_LIST_MS = 15_000;
const LEAD = 'Connect once. Feega does not save your sign in details.';

type Props = { space: Space; start?: string; onClose: () => void };

type Send = (act: PlanAct, agent: string, value?: string, provider?: string) => void;

type CardProps = { view: AccountView; send: Send };

function openUrl(url: string | null): void {
  const safe = safeHttps(url);
  if (!safe) {
    return;
  }

  void Linking.openURL(safe);
}

function SignIn({ view, send }: CardProps) {
  const [code, setCode] = useState('');
  const pasted = code.trim();

  const submit = () => {
    setCode('');
    send(PlanAct.Code, view.agent, pasted);
  };

  return (
    <View style={styles.actions}>
      {view.url ? <Button label="Open the sign in page" look={ButtonLook.Secondary} onPress={() => openUrl(view.url)} /> : null}
      <Field value={code} onChangeText={setCode} placeholder="Paste the code" autoCapitalize="none" autoCorrect={false} accessibilityLabel={`Sign in code for ${view.label}`} />
      <Button label="Continue" disabled={!pasted} onPress={submit} />
    </View>
  );
}

function KeySignIn({ view, send }: CardProps) {
  const [key, setKey] = useState('');
  const pasted = key.trim();

  const submit = () => {
    setKey('');
    send(PlanAct.Code, view.agent, pasted);
  };

  return (
    <View style={styles.actions}>
      {view.url ? <Button label="Get your key" look={ButtonLook.Secondary} onPress={() => openUrl(view.url)} /> : null}
      <Field value={key} onChangeText={setKey} placeholder="Paste your key" secureTextEntry autoCapitalize="none" autoCorrect={false} accessibilityLabel={`Key for ${view.label}`} />
      <Button label="Continue" disabled={!pasted} onPress={submit} />
    </View>
  );
}

function ShownCode({ code, url }: { code: string | null; url: string | null }) {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (value: string) =>
    void Clipboard.setStringAsync(value).then(
      () => setCopied(value),
      () => setCopied(null)
    );

  return (
    <View style={styles.actions}>
      {code ? (
        <View style={styles.codeBox}>
          <Text selectable style={styles.codeText}>{code}</Text>
        </View>
      ) : null}
      {code ? <Button label={copied === code ? 'Copied' : 'Copy code'} look={ButtonLook.Secondary} onPress={() => copy(code)} /> : null}
      {url ? <Button label="Open the sign in page" onPress={() => openUrl(url)} /> : null}
    </View>
  );
}

function Disconnect({ view, send }: CardProps) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <Button label="Disconnect" look={ButtonLook.Secondary} onPress={() => setAsking(true)} />;
  }

  return (
    <View style={styles.actions}>
      <Text style={styles.confirmText}>Disconnect {view.label}?</Text>
      <View style={styles.rowButtons}>
        <View style={styles.half}>
          <Button label="Keep" look={ButtonLook.Secondary} onPress={() => setAsking(false)} />
        </View>
        <View style={styles.half}>
          <Button label="Disconnect" look={ButtonLook.Danger} onPress={() => send(PlanAct.Leave, view.agent)} />
        </View>
      </View>
    </View>
  );
}

const BODY_OF: Record<AccountMode, (props: CardProps) => ReactNode> = {
  [AccountMode.Out]: ({ view, send }) => <Button label="Sign in" onPress={() => send(PlanAct.Start, view.agent)} />,
  [AccountMode.Opening]: () => null,
  [AccountMode.Checking]: () => null,
  [AccountMode.PasteCode]: (props) => <SignIn {...props} />,
  [AccountMode.PasteKey]: (props) => <KeySignIn {...props} />,
  [AccountMode.ShowCode]: ({ view }) => <ShownCode code={view.code} url={view.url} />,
  [AccountMode.Connected]: (props) => <Disconnect {...props} />,
  [AccountMode.Failed]: ({ view, send }) => <Button label="Try again" onPress={() => send(PlanAct.Start, view.agent)} />
};

function ProviderKey({ agent, provider, send, onBack }: { agent: string; provider: PlanProvider; send: Send; onBack: () => void }) {
  const [key, setKey] = useState('');
  const pasted = key.trim();

  const submit = () => {
    setKey('');
    send(PlanAct.Code, agent, pasted, provider.id);
  };

  return (
    <View style={styles.actions}>
      <Text style={styles.status}>{provider.label}</Text>
      {provider.url ? <Button label="Get your key" look={ButtonLook.Secondary} onPress={() => openUrl(provider.url)} /> : null}
      <Field value={key} onChangeText={setKey} placeholder="Paste your key" secureTextEntry autoCapitalize="none" autoCorrect={false} accessibilityLabel={`Key for ${provider.label}`} />
      <Button label="Continue" disabled={!pasted} onPress={submit} />
      <Button label="Other providers" look={ButtonLook.Plain} onPress={onBack} />
    </View>
  );
}

function ProviderLeave({ agent, provider, send, onKeep }: { agent: string; provider: PlanProvider; send: Send; onKeep: () => void }) {
  return (
    <View style={styles.actions}>
      <Text style={styles.confirmText}>Disconnect {provider.label}?</Text>
      <View style={styles.rowButtons}>
        <View style={styles.half}>
          <Button label="Keep" look={ButtonLook.Secondary} onPress={onKeep} />
        </View>
        <View style={styles.half}>
          <Button label="Disconnect" look={ButtonLook.Danger} onPress={() => (send(PlanAct.Leave, agent, undefined, provider.id), onKeep())} />
        </View>
      </View>
    </View>
  );
}

function OpenCodeCard({ view, send }: CardProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const providers = view.providers ?? [];
  const chosen = picked ? providers.find((item) => item.id === picked) : undefined;
  const toLeave = leaving ? providers.find((item) => item.id === leaving) : undefined;
  const showList = view.mode === AccountMode.PasteKey;

  const reset = () => {
    setPicked(null);
    setLeaving(null);
  };

  useEffect(() => {
    if (!showList) {
      setPicked(null);
    }
  }, [showList]);

  const cancel = () => {
    reset();
    send(PlanAct.Cancel, view.agent);
  };

  const pick = (item: PlanProvider) => {
    if (item.connected) {
      setLeaving(item.id);
      return;
    }

    setPicked(item.id);
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.names}>
          <Text style={styles.title}>{view.label}</Text>
          <Text style={styles.status}>{view.status}</Text>
        </View>
        {view.mode === AccountMode.Connected ? <Check size={18} color={color.text} /> : null}
      </View>
      {view.problem ? <Text style={styles.problem} accessibilityRole="alert">{view.problem}</Text> : null}
      {toLeave ? <ProviderLeave agent={view.agent} provider={toLeave} send={send} onKeep={() => setLeaving(null)} /> : null}
      {!toLeave && chosen && showList ? <ProviderKey agent={view.agent} provider={chosen} send={send} onBack={() => setPicked(null)} /> : null}
      {!toLeave && !chosen && showList ? (
        <View style={styles.actions}>
          <SheetGroup>
            {providers.map((item) => (
              <SheetRow key={item.id} title={item.label} selected={item.connected} chevron={!item.connected} onPress={() => pick(item)} />
            ))}
          </SheetGroup>
          <Button label="Cancel" look={ButtonLook.Plain} onPress={cancel} />
        </View>
      ) : null}
      {!toLeave && !showList && view.mode === AccountMode.Connected ? (
        <View style={styles.actions}>
          <Button label="Add another provider" look={ButtonLook.Secondary} onPress={() => send(PlanAct.Start, view.agent)} />
          <Disconnect view={view} send={send} />
        </View>
      ) : null}
      {!toLeave && !showList && view.mode !== AccountMode.Connected ? BODY_OF[view.mode]({ view, send }) : null}
      {!toLeave && !showList && view.mode !== AccountMode.Connected && canCancel(view.mode) ? <Button label="Cancel" look={ButtonLook.Plain} onPress={cancel} /> : null}
    </View>
  );
}

function AccountCard({ view, send }: CardProps) {
  if (view.providers) {
    return <OpenCodeCard view={view} send={send} />;
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.names}>
          <Text style={styles.title}>{view.label}</Text>
          <Text style={styles.status}>{view.status}</Text>
        </View>
        {view.mode === AccountMode.Connected ? <Check size={18} color={color.text} /> : null}
      </View>
      {view.problem ? <Text style={styles.problem} accessibilityRole="alert">{view.problem}</Text> : null}
      {BODY_OF[view.mode]({ view, send })}
      {canCancel(view.mode) ? <Button label="Cancel" look={ButtonLook.Plain} onPress={() => send(PlanAct.Cancel, view.agent)} /> : null}
    </View>
  );
}

export function AccountsSheet({ space, start, onClose }: Props) {
  const { api, enterProject } = useApp();
  const [phase, setPhase] = useState<SheetPhase>(SheetPhase.Opening);
  const [failure, setFailure] = useState(OPEN_FAILED);
  const [rows, setRows] = useState<PlanRow[]>([]);
  const [missing, setMissing] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const rowsRef = useRef<PlanRow[]>([]);
  const transportRef = useRef<Transport | null>(null);
  const startedRef = useRef(false);
  const wantedRef = useRef(start);
  const leavingRef = useRef(new Set<string>());

  useEffect(() => {
    const client = api();
    if (!client) {
      setFailure(OPEN_FAILED);
      setPhase(SheetPhase.Failed);

      return;
    }

    let left = false;
    let stop: (() => void) | undefined;
    let slow: ReturnType<typeof setTimeout> | undefined;
    const fail = (line: string) => {
      if (left) {
        return;
      }

      setFailure(line);
      setPhase(SheetPhase.Failed);
    };
    startedRef.current = false;
    setMissing(null);
    setPhase(SheetPhase.Opening);

    void (async () => {
      const outcome = await openCloud({ api: client, projectId: space.id, say: () => undefined, cancelled: () => left, clock: realClock });
      if (left) {
        return;
      }

      if (outcome.result !== Result.Ready) {
        fail(outcome.line || OPEN_FAILED);

        return;
      }

      try {
        const transport = await enterProject(space.id, space.name);
        if (left) {
          return;
        }

        transportRef.current = transport;
        if (!transport.plans) {
          setRows([]);
          setPhase(SheetPhase.Ready);

          return;
        }

        slow = setTimeout(() => fail(OPEN_FAILED), FIRST_LIST_MS);
        stop = transport.plans((next) => {
          clearTimeout(slow);
          if (left) {
            return;
          }

          rowsRef.current = next;
          next.filter((row) => row.state === PlanState.Out || (row.state === PlanState.In && row.providers)).forEach((row) => leavingRef.current.delete(row.agent));
          setRows(next);
          void seenPlans(next, wantedRef.current);
          setMissing((agent) => (agent && next.some((row) => row.agent === agent) ? null : agent));
          if (start && !startedRef.current) {
            startedRef.current = true;
            const target = next.find((row) => row.agent === start);
            setMissing(target ? null : start);
            if (target?.state === PlanState.Out) {
              transport.plan?.(PlanAct.Start, start);
            }
          }
          setPhase(SheetPhase.Ready);
        });
      } catch {
        fail(OPEN_FAILED);
      }
    })();

    return () => {
      left = true;
      clearTimeout(slow);
      stop?.();
      unfinished(rowsRef.current).forEach((agent) => transportRef.current?.plan?.(PlanAct.Cancel, agent));
      rowsRef.current = [];
      transportRef.current = null;
    };
  }, [space.id, space.name, attempt]);

  const send: Send = (act, agent, value, provider) => {
    const again = act === PlanAct.Start && leavingRef.current.has(agent);
    const sent = again ? PlanAct.Leave : act;
    if (sent === PlanAct.Start) {
      wantedRef.current = agent;
    }
    if (sent === PlanAct.Leave && provider === undefined) {
      wantedRef.current = undefined;
      leavingRef.current.add(agent);
    } else {
      leavingRef.current.delete(agent);
    }
    transportRef.current?.plan?.(sent, agent, value, provider);
  };

  return (
    <Sheet title="Your AI accounts" titleCase={TitleCase.Kept} size={SheetSize.Tall} onClose={onClose}>
      <Text style={styles.lead}>{LEAD}</Text>
      {phase === SheetPhase.Opening ? <SheetNote text={GETTING_READY} /> : null}
      {phase === SheetPhase.Failed ? (
        <View style={styles.actions}>
          <Text style={styles.problem} accessibilityRole="alert">{failure}</Text>
          <Button label="Try again" onPress={() => setAttempt((count) => count + 1)} />
        </View>
      ) : null}
      {phase === SheetPhase.Ready && missing && rows.length > 0 ? <SheetNote text={NOT_HERE_YET} /> : null}
      {phase === SheetPhase.Ready && rows.length === 0 ? <SheetNote text={NO_ACCOUNTS} /> : null}
      {phase === SheetPhase.Ready && rows.length > 0 ? (
        <SheetGroup>{rows.map((row) => <AccountCard key={row.agent} view={accountView(row)} send={send} />)}</SheetGroup>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { ...type.small, color: color.text3, paddingBottom: space.s4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  names: { flex: 1, gap: space.s1 },
  title: type.body,
  status: { ...type.small, color: color.text3 },
  card: { gap: space.s3, paddingVertical: space.s4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.divider },
  actions: { gap: space.s2 },
  confirmText: { ...type.body, color: color.text },
  rowButtons: { flexDirection: 'row', gap: space.s2 },
  half: { flex: 1 },
  problem: { ...type.small, color: color.errorInk },
  codeBox: { padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card, borderWidth: 1, borderColor: color.fieldBorder, alignItems: 'center' },
  codeText: { color: color.bright, fontFamily: face.mono, fontSize: font.large, letterSpacing: space.s1 }
});
