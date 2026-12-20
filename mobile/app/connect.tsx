import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { brand, face, font, radius, space } from '../src/theme';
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
    setNote('connecting…');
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
        {permission?.granted ? <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} /> : <Button label="allow the camera" onPress={() => void askPermission()} />}
        <Text style={styles.hint}>on your computer, run npx feega, open /phone-pairing and switch on allow phone.</Text>
        <Button label="back" look={ButtonLook.Outline} onPress={() => setMode(Mode.Pick)} />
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
      <Text style={styles.title}>connect</Text>

      <Text style={styles.section}>this network</Text>
      <Button label="scan a code" look={ButtonLook.Orange} onPress={() => setMode(Mode.Scan)} />

      <Text style={styles.section}>my computers</Text>
      {remote.length ? remote : <Text style={styles.hint}>none yet. sign in to feega on your computer.</Text>}

      <Text style={styles.section}>feega cloud</Text>
      {cloud.length ? cloud : <Text style={styles.hint}>no cloud machines.</Text>}

      <Button label="try the demo" look={ButtonLook.Outline} onPress={() => (tryDemo(), router.replace('/'))} />
      {note ? <Text style={styles.hint}>{note}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.bg },
  content: { padding: space.s6, paddingTop: 72, gap: space.s3 },
  title: { color: brand.ink, fontFamily: face.serif, fontSize: 56, lineHeight: 54, letterSpacing: -2.2 },
  section: { color: brand.ink3, fontFamily: face.body, fontSize: 15, marginTop: space.s3 },
  row: { backgroundColor: brand.card, borderWidth: 1, borderColor: brand.line, borderRadius: radius.card, padding: space.s3, flexDirection: 'row', justifyContent: 'space-between' },
  off: { opacity: 0.5 },
  rowTitle: { color: brand.ink, fontFamily: face.strong, fontSize: 17 },
  rowMeta: { color: brand.accentSoft, fontFamily: face.body, fontSize: 15 },
  hint: { color: brand.ink2, fontFamily: face.body, fontSize: 15, lineHeight: 22 },
  camera: { flex: 1, borderRadius: radius.lg }
});
