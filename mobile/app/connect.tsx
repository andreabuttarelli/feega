import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../src/app-state';
import { CLOUD_ENABLED } from '../src/config';
import { ChevronRight, Cloud, Laptop, Plus, Server } from 'lucide-react-native';
import { persisted } from '../src/persisted';
import { color, face, font, leading, radius, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Column } from '../src/layout';
import { inColumn } from '../src/ui/Centered';
import { ConnectionKind } from '../src/transport/connect';
import { isExpiredCode } from '../src/transport/phone-auth';
import { parsePairing, type PairingOffer } from '../src/transport/host-pair';
import { lastUsedFirst, MachineRole, OFF_HINT, ofCloud, ofRole, roleOf, stateLine } from '../src/transport/machines';
import { HostKind, listHosts, type Host } from '../src/transport/relay';
import { pairHint } from '../src/state/pair-hint';

const LAST_HOST_KEY = 'feega.lastHost';
const ICON_SIZE = 16;
const RELAY_COMMAND = 'npx feega relay token --client --sid <host id> --relay <wss://your-relay>';
const HOST_COMMAND = 'npx feega host';

const HOST_TO: Record<HostKind, ConnectionKind.Remote | ConnectionKind.Cloud> = { [HostKind.Own]: ConnectionKind.Remote, [HostKind.Cloud]: ConnectionKind.Cloud };

const ICON_OF_ROLE: Record<MachineRole, typeof Laptop> = { [MachineRole.Computer]: Laptop, [MachineRole.Server]: Server };

const iconOf = (host: Host): typeof Laptop => {
  const role = roleOf(host);

  return role ? ICON_OF_ROLE[role] : Cloud;
};

enum Mode {
  Pick = 'pick',
  AddComputer = 'add-computer',
  AddServer = 'add-server',
  Scan = 'scan'
}

const ADD_LINES: Record<MachineRole, string> = {
  [MachineRole.Computer]: 'Pair with the Feega app or npx feega.',
  [MachineRole.Server]: `Run ${HOST_COMMAND} on it.`
};

function Connect() {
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

  if (mode === Mode.Scan) {
    return (
      <View style={[styles.screen, styles.scan]}>
        {permission?.granted ? <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} /> : <Button label="Allow the camera" onPress={() => void askPermission()} />}
        <Text style={styles.hint}>On your computer, run npx feega, open /phone-pairing and switch on allow phone.</Text>
        <Button label="Back" look={ButtonLook.Secondary} onPress={() => setMode(Mode.AddComputer)} />
      </View>
    );
  }

  const now = Date.now();
  const sections: { title: string; items: Host[] }[] = [
    { title: 'Computers', items: lastUsedFirst(ofRole(hosts, MachineRole.Computer), lastUsed) },
    { title: 'Servers', items: lastUsedFirst(ofRole(hosts, MachineRole.Server), lastUsed) },
    ...(CLOUD_ENABLED ? [{ title: 'Feega Cloud', items: lastUsedFirst(ofCloud(hosts), lastUsed) }] : [])
  ].filter((section) => section.items.length);

  if (mode === Mode.AddComputer || mode === Mode.AddServer) {
    const computer = mode === Mode.AddComputer;

    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{computer ? 'Add a computer' : 'Add a server'}</Text>
        {note ? <Text style={styles.status}>{note}</Text> : null}
        {expired ? <Button label="Try again" onPress={() => (setExpired(false), setNote(''), setMode(Mode.Scan))} /> : null}
        {computer ? (
          <>
            <Text style={styles.sub}>Open Feega on your computer and sign in with this account, and it shows up on the list. Or pair it with a code.</Text>
            <Button label="Scan code" onPress={() => setMode(Mode.Scan)} />
            <Text style={styles.scanHint}>{pairHint()}</Text>
            <View style={styles.ways}>
              <TextInput style={styles.input} value={pasted} onChangeText={setPasted} autoFocus={paste === '1'} placeholder="Paste a pairing link: feega://pair…" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} />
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
              <TextInput style={styles.input} value={mine} onChangeText={setMine} placeholder="Paste the link it printed" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} />
              <Button label="Connect to my relay" look={ButtonLook.Secondary} disabled={!mine.trim()} onPress={myRelay} />
            </View>
          </>
        )}
        <Button label="Back" look={ButtonLook.Plain} onPress={() => setMode(Mode.Pick)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Where do you work?</Text>
      <Text style={styles.sub}>{sections.length ? 'Pick a machine. One tap connects.' : 'Add the machine your agents run on.'}</Text>

      {note ? <Text style={styles.status}>{note}</Text> : null}
      {expired ? <Button label="Try again" onPress={() => (setExpired(false), setNote(''), setMode(Mode.Scan))} /> : null}

      {sections.map((section) => (
        <View key={section.title}>
          <Text style={styles.label}>{section.title}</Text>
          <View style={styles.group}>
            {section.items.map((host, index) => {
              const Icon = iconOf(host);
              const role = roleOf(host);

              return (
                <Pressable key={host.id} accessibilityRole="button" accessibilityLabel={host.name} disabled={!host.online} onPress={() => open(host)} style={[styles.row, index > 0 && styles.divided]}>
                  <View style={styles.tile}>
                    <Icon size={ICON_SIZE} color={color.text2} />
                  </View>
                  <View style={styles.grow}>
                    <Text style={[styles.name, !host.online && styles.off]}>{host.name}</Text>
                    <Text style={styles.meta}>{stateLine(host, now)}</Text>
                    {!host.online && role ? <Text style={styles.meta}>{OFF_HINT[role]}</Text> : null}
                  </View>
                  <View style={[styles.dot, host.online ? styles.dotOn : styles.dotOff]} />
                  {host.online ? <ChevronRight size={ICON_SIZE} color={color.text3} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}

      <View style={styles.group}>
        {[
          { role: MachineRole.Computer, title: 'Add a computer', mode: Mode.AddComputer },
          { role: MachineRole.Server, title: 'Add a server', mode: Mode.AddServer }
        ].map((entry, index) => (
          <Pressable key={entry.title} accessibilityRole="button" accessibilityLabel={entry.title} onPress={() => setMode(entry.mode)} style={[styles.row, index > 0 && styles.divided]}>
            <View style={styles.tile}>
              <Plus size={ICON_SIZE} color={color.text2} />
            </View>
            <View style={styles.grow}>
              <Text style={styles.name}>{entry.title}</Text>
              {sections.length ? null : <Text style={styles.meta}>{ADD_LINES[entry.role]}</Text>}
            </View>
            <ChevronRight size={ICON_SIZE} color={color.text3} />
          </Pressable>
        ))}
      </View>

      {session ? <Button label="Sign out" look={ButtonLook.Plain} onPress={() => void signOut()} /> : null}

      <Pressable accessibilityRole="button" accessibilityLabel="Try the demo" onPress={() => (tryDemo(), router.replace('/'))} style={styles.demo}>
        <Text style={styles.demoText}>
          No machine? <Text style={styles.demoLink}>Try the demo</Text>
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  scan: { padding: space.gutter, paddingTop: space.s12, gap: space.s3 },
  content: { flexGrow: 1, paddingHorizontal: space.gutter, paddingTop: space.s12, paddingBottom: space.s8 },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.large, letterSpacing: -0.8, marginBottom: space.s1 },
  sub: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b, marginBottom: space.gutter },
  status: { backgroundColor: color.statusBg, color: color.statusInk, fontFamily: face.body, fontSize: font.label, paddingVertical: space.s3, paddingHorizontal: space.s3, borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.gutter },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.label, marginHorizontal: space.s1, marginBottom: space.s2 },
  group: { backgroundColor: color.card, borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.s6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingVertical: space.s3, paddingHorizontal: space.s4 },
  divided: { borderTopWidth: 1, borderTopColor: color.divider },
  tile: { width: 30, height: 30, borderRadius: radius.lg, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  name: { color: color.text, fontFamily: face.body, fontSize: font.body },
  off: { color: color.text3 },
  meta: { color: color.text2, fontFamily: face.body, fontSize: font.small, marginTop: space.s1 },
  dot: { width: 7, height: 7, borderRadius: radius.full },
  dotOn: { backgroundColor: color.online, borderWidth: 2, borderColor: color.onlineRing, width: 11, height: 11 },
  dotOff: { backgroundColor: color.offline },
  scanHint: { color: color.text2, fontFamily: face.body, fontSize: font.small, lineHeight: leading.m, textAlign: 'center', marginTop: space.s2, marginBottom: space.s6 },
  hint: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  ways: { gap: space.s2, marginBottom: space.gutter },
  code: { color: color.text, backgroundColor: color.card, fontFamily: 'Courier', fontSize: font.label, padding: space.s3, borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.gutter },
  input: { height: 44, borderRadius: radius.lg, backgroundColor: color.tile, color: color.text, paddingHorizontal: space.s3, fontFamily: face.body, fontSize: font.body },
  demo: { marginTop: 'auto', alignItems: 'center', paddingTop: space.s4 },
  demoText: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  demoLink: { color: color.text },
  camera: { flex: 1, borderRadius: radius.lg }
});

export default inColumn(Connect, Column.Form);
