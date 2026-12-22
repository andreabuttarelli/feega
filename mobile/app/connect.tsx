import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../src/app-state';
import { ChevronRight, Cloud, Laptop } from 'lucide-react-native';
import { color, face, font, radius, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Column } from '../src/layout';
import { inColumn } from '../src/ui/Centered';
import { ConnectionKind } from '../src/transport/connect';
import { isExpiredCode } from '../src/transport/phone-auth';
import { parsePairing, type PairingOffer } from '../src/transport/host-pair';
import { HostKind, listHosts, type Host } from '../src/transport/relay';

const HOST_LOOK: Record<HostKind, { to: ConnectionKind.Remote | ConnectionKind.Cloud; meta: string; Icon: typeof Laptop }> = {
  [HostKind.Own]: { to: ConnectionKind.Remote, meta: 'This account', Icon: Laptop },
  [HostKind.Cloud]: { to: ConnectionKind.Cloud, meta: 'Feega Cloud', Icon: Cloud }
};

const ICON_SIZE = 16;

enum Mode {
  Pick = 'pick',
  Scan = 'scan'
}

function Connect() {
  const { use, pairWith, tryDemo, api } = useApp();
  const router = useRouter();
  const { paste } = useLocalSearchParams<{ paste?: string }>();
  const [mode, setMode] = useState(Mode.Pick);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [note, setNote] = useState('');
  const [pasted, setPasted] = useState('');
  const [mine, setMine] = useState('');
  const [more, setMore] = useState(paste === '1');
  const [advanced, setAdvanced] = useState(false);
  const [expired, setExpired] = useState(false);
  const [permission, askPermission] = useCameraPermissions();
  const pairing = useRef(false);

  useEffect(() => {
    const current = api();
    current && listHosts(current).then(setHosts, (error) => setNote(String(error.message ?? error)));
  }, [api]);

  const attach = async (connection: Parameters<typeof use>[0] | PairingOffer) => {
    setExpired(false);
    setNote('name' in connection ? `Connecting to ${connection.name}…` : 'Connecting…');
    try {
      await ('kind' in connection ? use(connection) : pairWith(connection));
      router.replace('/');
    } catch (error) {
      pairing.current = false;
      setNote((error as Error).message);
      setExpired(isExpiredCode(error));
      setMode(Mode.Pick);
    }
  };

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
      setNote('That is not a relay link. Run npx feega relay token --client on your computer.');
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
        <Button label="Back" look={ButtonLook.Quiet} onPress={() => setMode(Mode.Pick)} />
      </View>
    );
  }

  const ordered = [...hosts.filter((host) => host.kind === HostKind.Own), ...hosts.filter((host) => host.kind === HostKind.Cloud)];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Connect</Text>
      <Text style={styles.sub}>Pick a computer running Feega.</Text>

      {note ? <Text style={styles.status}>{note}</Text> : null}
      {expired ? <Button label="Try again" onPress={() => (setExpired(false), setNote(''), setMode(Mode.Scan))} /> : null}

      <Text style={styles.label}>Your computers</Text>
      <View style={styles.group}>
        {ordered.length ? (
          ordered.map((host, index) => {
            const look = HOST_LOOK[host.kind];
            return (
              <Pressable key={host.id} accessibilityRole="button" accessibilityLabel={host.name} disabled={!host.online} onPress={() => void attach({ kind: look.to, hostId: host.id, name: host.name })} style={[styles.row, index > 0 && styles.divided]}>
                <View style={styles.tile}>
                  <look.Icon size={ICON_SIZE} color={color.text2} />
                </View>
                <View style={styles.grow}>
                  <Text style={[styles.name, !host.online && styles.off]}>{host.name}</Text>
                  <Text style={styles.meta}>{host.online ? look.meta : 'Offline'}</Text>
                </View>
                <View style={[styles.dot, host.online ? styles.dotOn : styles.dotOff]} />
                {host.online ? <ChevronRight size={ICON_SIZE} color={color.text3} /> : null}
              </Pressable>
            );
          })
        ) : (
          <View style={styles.emptyRow}>
            <Text style={styles.name}>No computers yet</Text>
            <Text style={styles.emptyMeta}>Open Feega on your computer and sign in with this account. It shows up here.</Text>
          </View>
        )}
      </View>

      <Button label="Scan code" onPress={() => setMode(Mode.Scan)} />
      <Text style={styles.scanHint}>On your computer: Feega → Phone → show code.</Text>

      <View style={styles.group}>
        <Pressable accessibilityRole="button" accessibilityLabel="Other ways" onPress={() => setMore(!more)} style={styles.row}>
          <Text style={[styles.name, styles.grow]}>Other ways</Text>
          <ChevronRight size={ICON_SIZE} color={color.text3} style={more ? styles.open : undefined} />
        </Pressable>
        {more ? (
          <View style={[styles.divided, styles.ways]}>
            <TextInput style={styles.input} value={pasted} onChangeText={setPasted} autoFocus={paste === '1'} placeholder="Paste a pairing link" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} />
            <Button label="Connect with the link" look={ButtonLook.Quiet} disabled={!pasted.trim()} onPress={pastedLink} />
            <Pressable accessibilityRole="button" accessibilityLabel="Advanced" onPress={() => setAdvanced(!advanced)} style={styles.advanced}>
              <Text style={[styles.meta, styles.grow]}>Advanced</Text>
              <ChevronRight size={ICON_SIZE} color={color.text3} style={advanced ? styles.open : undefined} />
            </Pressable>
            {advanced ? (
              <>
                <TextInput style={styles.input} value={mine} onChangeText={setMine} placeholder="Paste the link from feega relay token" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} />
                <Button label="Connect to my relay" look={ButtonLook.Quiet} disabled={!mine.trim()} onPress={myRelay} />
              </>
            ) : null}
          </View>
        ) : null}
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Try the demo" onPress={() => (tryDemo(), router.replace('/'))} style={styles.demo}>
        <Text style={styles.demoText}>
          No computer? <Text style={styles.demoLink}>Try the demo</Text>
        </Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  scan: { padding: space.s5, paddingTop: 72, gap: space.s3 },
  content: { flexGrow: 1, paddingHorizontal: space.s5, paddingTop: 62, paddingBottom: 34 },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.title, letterSpacing: -0.8, marginBottom: space.s1 },
  sub: { color: color.text2, fontFamily: face.body, fontSize: font.sub, lineHeight: 20, marginBottom: space.s6 },
  status: { backgroundColor: color.statusBg, color: color.statusInk, fontFamily: face.body, fontSize: font.md, paddingVertical: 10, paddingHorizontal: space.s3, borderRadius: radius.lg, overflow: 'hidden', marginBottom: space.s5 },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.md, marginHorizontal: space.s1, marginBottom: space.s2 },
  group: { backgroundColor: color.card, borderRadius: radius.group, overflow: 'hidden', marginBottom: space.s6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingVertical: space.s3, paddingHorizontal: 14 },
  divided: { borderTopWidth: 1, borderTopColor: color.divider },
  tile: { width: 30, height: 30, borderRadius: radius.tile, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  name: { color: color.text, fontFamily: face.body, fontSize: font.body },
  off: { color: color.text3 },
  meta: { color: color.text2, fontFamily: face.body, fontSize: font.sm, marginTop: 1 },
  dot: { width: 7, height: 7, borderRadius: radius.full },
  dotOn: { backgroundColor: color.online, borderWidth: 2, borderColor: color.onlineRing, width: 11, height: 11 },
  dotOff: { backgroundColor: color.offline },
  open: { transform: [{ rotate: '90deg' }] },
  emptyRow: { paddingVertical: space.s5, paddingHorizontal: 14, gap: space.s1 },
  emptyMeta: { color: color.text2, fontFamily: face.body, fontSize: font.md, lineHeight: 18 },
  scanHint: { color: color.text2, fontFamily: face.body, fontSize: font.sm, lineHeight: 17, textAlign: 'center', marginTop: space.s2, marginBottom: space.s6 },
  hint: { color: color.text2, fontFamily: face.body, fontSize: font.sub, lineHeight: 20 },
  advanced: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.s2 },
  ways: { padding: 14, gap: space.s2 },
  input: { height: 44, borderRadius: radius.lg, backgroundColor: color.tile, color: color.text, paddingHorizontal: space.s3, fontFamily: face.body, fontSize: font.body },
  demo: { marginTop: 'auto', alignItems: 'center', paddingTop: space.s4 },
  demoText: { color: color.text2, fontFamily: face.body, fontSize: font.md },
  demoLink: { color: color.text },
  camera: { flex: 1, borderRadius: radius.lg }
});

export default inColumn(Connect, Column.Form);
