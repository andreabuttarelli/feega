import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { CLOUD_ENABLED } from '../src/config';
import * as Clipboard from 'expo-clipboard';
import { Check, Cloud, Copy, Laptop, Server } from 'lucide-react-native';
import { persisted } from '../src/persisted';
import { TAP, color, radius, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Column } from '../src/layout';
import { Centered } from '../src/ui/Centered';
import { Field } from '../src/ui/kit/Inputs';
import { Row, Section } from '../src/ui/kit/Rows';
import { Screen } from '../src/ui/kit/Screen';
import { ConnectionKind } from '../src/transport/connect';
import { isExpiredCode } from '../src/transport/phone-auth';
import { parsePairing, type PairingOffer } from '../src/transport/host-pair';
import { lastUsedFirst, MachineRole, OFF_HINT, ofCloud, ofRole, roleOf, stateLine } from '../src/transport/machines';
import { HostKind, listHosts, type Host } from '../src/transport/relay';
import { pairHint } from '../src/state/pair-hint';

const LAST_HOST_KEY = 'feega.lastHost';
const ICON_SIZE = 16;
const CHOICE_ICON = 28;
const RELAY_COMMAND = 'npx feega relay token --client --sid <host id> --relay <wss://your-relay>';
const HOST_COMMAND = 'npx feega host';
const COMPUTER_COMMAND = 'npx feega';
const COPIED_MS = 1500;

const HOST_TO: Record<HostKind, ConnectionKind.Remote | ConnectionKind.Cloud> = { [HostKind.Own]: ConnectionKind.Remote, [HostKind.Cloud]: ConnectionKind.Cloud };

const ICON_OF_ROLE: Record<MachineRole, typeof Laptop> = { [MachineRole.Computer]: Laptop, [MachineRole.Server]: Server };

const iconOf = (host: Host): typeof Laptop => {
  const role = roleOf(host);

  return role ? ICON_OF_ROLE[role] : Cloud;
};

type ChoiceProps = { icon: typeof Laptop; title: string; note: string; command: string; onOpen: () => void };

function Choice({ icon: Icon, title, note, command, onOpen }: ChoiceProps) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await Clipboard.setStringAsync(command);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <View style={styles.choice}>
      <Pressable style={styles.choiceBody} onPress={onOpen} accessibilityRole="button" accessibilityLabel={title}>
        <Icon size={CHOICE_ICON} color={color.text} />
        <Text style={type.title}>{title}</Text>
        <Text style={styles.sub}>{note}</Text>
      </Pressable>
      <Pressable style={styles.command} onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={`Copy ${command}`}>
        <Text style={styles.commandText}>{command}</Text>
        {copied ? <Check size={ICON_SIZE} color={color.text} /> : <Copy size={ICON_SIZE} color={color.text2} />}
      </Pressable>
    </View>
  );
}

enum Mode {
  Pick = 'pick',
  AddComputer = 'add-computer',
  AddServer = 'add-server',
  Scan = 'scan'
}

export default function Connect() {
  const { use, pairWith, tryDemo, api, session, signOut } = useApp();
  const router = useRouter();
  const { paste } = useLocalSearchParams<{ paste?: string }>();
  const [mode, setMode] = useState(paste === '1' ? Mode.AddComputer : Mode.Pick);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [lastUsed, setLastUsed] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [pasted, setPasted] = useState('');
  const [mine, setMine] = useState('');
  const [expired, setExpired] = useState(false);
  const [permission, askPermission] = useCameraPermissions();
  const pairing = useRef(false);

  useEffect(() => {
    void persisted.get(LAST_HOST_KEY).then(setLastUsed);
    const current = api();
    current && listHosts(current).then(setHosts, (error) => setNote(String(error.message ?? error)));
  }, [api]);

  const attach = async (connection: Parameters<typeof use>[0] | PairingOffer) => {
    setExpired(false);
    setNote('name' in connection ? `Connecting to ${connection.name}…` : 'Connecting…');
    try {
      await ('kind' in connection ? use(connection) : pairWith(connection));
      'hostId' in connection && (await persisted.set(LAST_HOST_KEY, connection.hostId));
      router.replace('/');
    } catch (error) {
      pairing.current = false;
      setNote((error as Error).message);
      setExpired(isExpiredCode(error));
      setMode(Mode.Pick);
    }
  };

  const open = (host: Host) => void attach({ kind: HOST_TO[host.kind], hostId: host.id, name: host.name });

  const pastedLink = () => {
    const offer = parsePairing(pasted.trim());
    if (!offer) {
      setNote('That is not a pairing link. It starts with feega://pair.');
      return;
    }

    void attach(offer);
  };

  const myRelay = () => {
    const address = mine.trim();
    if (!/^https?:\/\/\S+\/__feega\/auth\?token=\S+$/.test(address)) {
      setNote(`That is not a relay link. Run ${RELAY_COMMAND} on your relay and paste the link it prints.`);
      return;
    }

    void attach({ kind: ConnectionKind.Link, link: address, name: new URL(address).host });
  };

  const scanned = ({ data }: { data: string }) => {
    const offer = parsePairing(data);
    if (!offer || pairing.current) {
      return;
    }

    pairing.current = true;
    void attach(offer);
  };

  const backToPick = () => {
    if (mode === Mode.Scan) {
      setMode(Mode.AddComputer);
      return true;
    }

    if (mode !== Mode.Pick) {
      setMode(Mode.Pick);
      return true;
    }

    return false;
  };

  if (mode === Mode.Scan) {
    return (
      <Screen title="scan code" onBack={backToPick} footer={<Text style={styles.hint}>On your computer, run npx feega, open /phone-pairing and switch on allow phone.</Text>}>
        <Centered width={Column.Form} style={styles.column}>
          {permission?.granted ? <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} /> : <Button label="Allow the camera" onPress={() => void askPermission()} />}
        </Centered>
      </Screen>
    );
  }

  const now = Date.now();
  const sections: { title: string; items: Host[] }[] = [
    { title: 'Computers', items: lastUsedFirst(ofRole(hosts, MachineRole.Computer), lastUsed) },
    { title: 'Servers', items: lastUsedFirst(ofRole(hosts, MachineRole.Server), lastUsed) },
    ...(CLOUD_ENABLED ? [{ title: 'Feega Cloud', items: lastUsedFirst(ofCloud(hosts), lastUsed) }] : [])
  ].filter((section) => section.items.length);

  const status = note ? <Text style={styles.status}>{note}</Text> : null;
  const retry = expired ? <Button label="Try again" onPress={() => (setExpired(false), setNote(''), setMode(Mode.Scan))} /> : null;

  if (mode === Mode.AddComputer || mode === Mode.AddServer) {
    const computer = mode === Mode.AddComputer;

    return (
      <Screen title={computer ? 'add a computer' : 'add a server'} onBack={backToPick}>
        <Centered width={Column.Form} style={styles.column}>
          {status}
          {retry}
          {computer ? (
            <>
              <Text style={styles.sub}>Open Feega on your computer and sign in with this account, and it shows up on the list. Or pair it with a code.</Text>
              <Button label="Scan code" onPress={() => setMode(Mode.Scan)} />
              <Text style={styles.scanHint}>{pairHint()}</Text>
              <View style={styles.ways}>
                <Field value={pasted} onChangeText={setPasted} autoFocus={paste === '1'} placeholder="Paste a pairing link: feega://pair…" autoCapitalize="none" autoCorrect={false} />
                <Button label="Connect with the link" look={ButtonLook.Secondary} disabled={!pasted.trim()} onPress={pastedLink} />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.sub}>On the server, run this and sign in with this account. It shows up on the list.</Text>
              <Text style={styles.code}>{HOST_COMMAND}</Text>
              <Text style={styles.sub}>If you run your own relay, run this on it and paste the link it prints.</Text>
              <Text style={styles.code}>{RELAY_COMMAND}</Text>
              <View style={styles.ways}>
                <Field value={mine} onChangeText={setMine} placeholder="Paste the link it printed" autoCapitalize="none" autoCorrect={false} />
                <Button label="Connect to my relay" look={ButtonLook.Secondary} disabled={!mine.trim()} onPress={myRelay} />
              </View>
            </>
          )}
        </Centered>
      </Screen>
    );
  }

  const footer = (
    <>
      {session ? <Button label="Sign out" look={ButtonLook.Plain} onPress={() => void signOut()} /> : null}
      <Button label="Try the demo" look={ButtonLook.Plain} onPress={() => (tryDemo(), router.replace('/'))} />
    </>
  );

  return (
    <Screen title="where do you work?" footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        <Text style={styles.sub}>{sections.length ? 'Pick a machine. One tap connects.' : 'Add the machine your agents run on.'}</Text>
        {status}
        {retry}

        {sections.map((section) => (
          <Section key={section.title} title={section.title}>
            {section.items.map((host) => {
              const Icon = iconOf(host);
              const role = roleOf(host);

              return (
                <Row
                  key={host.id}
                  title={host.name}
                  note={[stateLine(host, now), !host.online && role ? OFF_HINT[role] : ''].filter(Boolean).join('. ')}
                  lead={<Icon size={ICON_SIZE} color={color.text2} />}
                  trail={<View style={[styles.dot, host.online ? styles.dotOn : styles.dotOff]} />}
                  chevron={host.online}
                  onPress={host.online ? () => open(host) : undefined}
                  label={host.name}
                />
              );
            })}
          </Section>
        ))}

        {sections.length ? <Text style={styles.label}>Add a machine</Text> : null}
        <Choice icon={Laptop} title="Your computer" note="Run Feega on it and sign in with this account, or pair it with a code." command={COMPUTER_COMMAND} onOpen={() => setMode(Mode.AddComputer)} />
        <Choice icon={Server} title="A server" note="Run this on it and sign in with this account. It shows up on the list." command={HOST_COMMAND} onOpen={() => setMode(Mode.AddServer)} />
      </Centered>
    </Screen>
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s4 },
  sub: { ...type.body, color: color.text2 },
  status: { ...type.label, backgroundColor: color.statusBg, color: color.statusInk, padding: space.s3, borderRadius: radius.sm, overflow: 'hidden' },
  dot: { width: DOT, height: DOT, borderRadius: radius.full },
  dotOn: { backgroundColor: color.online },
  dotOff: { backgroundColor: color.offline },
  scanHint: { ...type.small, color: color.text2 },
  hint: { ...type.small, color: color.text2 },
  ways: { gap: space.s2 },
  code: { ...type.mono, backgroundColor: color.card, padding: space.s3, borderRadius: radius.sm, overflow: 'hidden' },
  label: { ...type.label, color: color.text2 },
  choice: { gap: space.s3, padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card },
  choiceBody: { gap: space.s2 },
  command: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: TAP, paddingHorizontal: space.s3, borderRadius: radius.sm, backgroundColor: color.input },
  commandText: type.mono,
  camera: { height: 360, borderRadius: radius.lg }
});
