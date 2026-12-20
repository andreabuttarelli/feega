import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { color, font, radius, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { ConnectionKind } from '../src/transport/connect';
import { parsePairing } from '../src/transport/host-pair';
import { HostKind, listHosts, type Host } from '../src/transport/relay';

enum Mode {
  Pick = 'pick',
  Scan = 'scan'
}

export default function Connect() {
  const { use, tryDemo, api } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState(Mode.Pick);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [note, setNote] = useState('');
  const [permission, askPermission] = useCameraPermissions();

  useEffect(() => {
    const current = api();
    current && listHosts(current).then(setHosts, (error) => setNote(String(error.message ?? error)));
  }, [api]);

  const attach = async (connection: Parameters<typeof use>[0]) => {
    setNote('Connecting…');
    try {
      await use(connection);
      router.replace('/');
    } catch (error) {
      setNote((error as Error).message);
      setMode(Mode.Pick);
    }
  };

  const scanned = ({ data }: { data: string }) => {
    const offer = parsePairing(data);
    offer && void attach({ kind: ConnectionKind.Lan, offer });
  };

  if (mode === Mode.Scan) {
    return (
      <View style={styles.screen}>
        {permission?.granted ? <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} /> : <Button label="Allow the camera" onPress={() => void askPermission()} />}
        <Text style={styles.hint}>On your computer, run npx feega, open /phone-pairing and switch on Allow phone.</Text>
        <Button label="Back" look={ButtonLook.Quiet} onPress={() => setMode(Mode.Pick)} />
      </View>
    );
  }

  const rows = (kind: HostKind, to: ConnectionKind.Remote | ConnectionKind.Cloud) =>
    hosts
      .filter((host) => host.kind === kind)
      .map((host) => (
        <Pressable key={host.id} disabled={!host.online} onPress={() => void attach({ kind: to, hostId: host.id, name: host.name })} style={[styles.row, !host.online && styles.off]}>
          <Text style={styles.rowTitle}>{host.name}</Text>
          <Text style={styles.rowMeta}>{host.online ? 'Online' : 'Offline'}</Text>
        </Pressable>
      ));

  const remote = rows(HostKind.Own, ConnectionKind.Remote);
  const cloud = rows(HostKind.Cloud, ConnectionKind.Cloud);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Connect</Text>

      <Text style={styles.section}>This network</Text>
      <Button label="Scan a code" onPress={() => setMode(Mode.Scan)} />

      <Text style={styles.section}>My computers</Text>
      {remote.length ? remote : <Text style={styles.hint}>None yet. Sign in to Feega on your computer.</Text>}

      <Text style={styles.section}>Feega Cloud</Text>
      {cloud.length ? cloud : <Text style={styles.hint}>No Cloud machines.</Text>}

      <Button label="Try the demo" look={ButtonLook.Quiet} onPress={() => (tryDemo(), router.replace('/'))} />
      {note ? <Text style={styles.hint}>{note}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  content: { padding: space.s6, paddingTop: 72, gap: space.s3 },
  title: { color: color.text, fontSize: 32, fontWeight: '650' as never, letterSpacing: -0.6 },
  section: { color: color.text2, fontSize: font.md, marginTop: space.s3 },
  row: { backgroundColor: color.input, borderRadius: radius.md, padding: space.s3, flexDirection: 'row', justifyContent: 'space-between' },
  off: { opacity: 0.5 },
  rowTitle: { color: color.text, fontSize: font.body },
  rowMeta: { color: color.text2, fontSize: font.md },
  hint: { color: color.text2, fontSize: font.md, lineHeight: 20 },
  camera: { flex: 1, borderRadius: radius.lg }
});
