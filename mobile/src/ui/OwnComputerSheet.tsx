import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Laptop, Server, type LucideIcon } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { API_BASE, useApp } from '../app-state';
import { NO_CAMERA } from '../state/photos';
import { pairHint } from '../state/pair-hint';
import { Attempt, connectionTo, useAttach } from '../start/use-attach';
import { Refresh, useMachines } from '../start/use-machines';
import { color, radius, space, type } from '../theme';
import { parsePairing } from '../transport/host-pair';
import { MachineRole, OFF_HINT, ofRole, stateLine } from '../transport/machines';
import { NOT_A_LINK, pastedLink } from '../transport/pasted';
import type { Host } from '../transport/relay';
import { Button, ButtonLook } from './Button';
import { CommandLine } from './CommandLine';
import { Field } from './kit/Inputs';
import { Sheet, SheetSize } from './Sheet';
import { SheetRow } from './SheetRow';

const HOST_COMMAND = 'npx feega host';
const HOSTS_PAGE = `${API_BASE}/app/hosts`;
const ICON = 20;
const DOT = 8;
const CAMERA_HEIGHT = 320;
const NO_CAMERA_LINE = `${NO_CAMERA} Paste the link instead.`;

type Way = { title: string; note: string; icon: LucideIcon; help: string; paste: string };

const WAYS: Record<MachineRole, Way> = {
  [MachineRole.Computer]: { title: 'Your computer', note: 'With Feega open and running', icon: Laptop, help: pairHint(), paste: 'Or paste the link' },
  [MachineRole.Server]: { title: 'Your host', note: 'Any machine that runs npx feega host', icon: Server, help: 'Run this on the machine, then confirm its code on the Hosts page and allow remote access. It shows up here.', paste: 'Or paste a link from your own relay' }
};

function Machine({ host, role, onOpen }: { host: Host; role: MachineRole; onOpen: () => void }) {
  const line = stateLine(host, Date.now());

  return (
    <SheetRow
      title={host.name}
      note={host.online ? line : `${line}. ${OFF_HINT[role]}`}
      lead={<View style={[styles.dot, host.online && styles.on]} />}
      chevron={host.online}
      disabled={!host.online}
      onPress={onOpen}
    />
  );
}

export function OwnComputerSheet({ onClose }: { onClose: () => void }) {
  const machines = useMachines(Refresh.Live);
  const { session } = useApp();
  const { attempt, note, attach, say, clear } = useAttach();
  const [role, setRole] = useState<MachineRole | null>(null);
  const [scanning, setScanning] = useState(false);
  const [pasted, setPasted] = useState('');
  const [permission, askPermission] = useCameraPermissions();

  const status = note ? <Text style={[styles.status, attempt !== Attempt.Busy && styles.problem]} accessibilityRole="alert">{note}</Text> : null;

  if (role === null) {
    return (
      <Sheet title="use your own computer" onClose={onClose}>
        {Object.values(MachineRole).map((each) => {
          const { title, note: about, icon: Icon } = WAYS[each];

          return <SheetRow key={each} title={title} note={about} lead={<Icon size={ICON} color={color.text2} />} chevron onPress={() => setRole(each)} />;
        })}
      </Sheet>
    );
  }

  const scan = () => {
    clear();
    setScanning(true);
    permission?.granted || void askPermission();
  };

  const scanned = ({ data }: { data: string }) => {
    const offer = parsePairing(data);
    if (!offer) {
      return;
    }

    setScanning(false);
    void attach(offer);
  };

  const noCamera = () => {
    setScanning(false);
    say(NO_CAMERA_LINE);
  };

  if (scanning) {
    return (
      <Sheet title="scan the code" size={SheetSize.Tall} onClose={onClose} onBack={() => setScanning(false)}>
        <View style={styles.column}>
          {permission?.granted ? <CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} onMountError={noCamera} /> : <Button label="Allow the camera" onPress={() => void askPermission()} />}
          <Text style={styles.help}>{WAYS[role].help}</Text>
        </View>
      </Sheet>
    );
  }

  const paste = () => {
    const target = pastedLink(pasted);
    target ? void attach(target) : say(NOT_A_LINK);
  };

  const leave = () => {
    clear();
    setRole(null);
  };

  const signIn = () => {
    onClose();
    router.push('/login');
  };

  const NEXT: Record<MachineRole, ReactNode> = {
    [MachineRole.Computer]: <Button label={attempt === Attempt.Expired ? 'Scan a new code' : 'Scan the code'} disabled={attempt === Attempt.Busy} onPress={scan} />,
    [MachineRole.Server]: (
      <>
        <CommandLine command={HOST_COMMAND} />
        {session ? <Button label="Open the Hosts page" onPress={() => void Linking.openURL(HOSTS_PAGE)} /> : <Button label="Sign in to see your hosts" onPress={signIn} />}
      </>
    )
  };

  return (
    <Sheet title={WAYS[role].title} size={SheetSize.Tall} onClose={onClose} onBack={leave}>
      <View style={styles.column}>
        {status}
        {ofRole(machines, role).map((host) => (
          <Machine key={host.id} host={host} role={role} onOpen={() => void attach(connectionTo(host))} />
        ))}
        <Text style={styles.help}>{WAYS[role].help}</Text>
        {NEXT[role]}
        <Field value={pasted} onChangeText={setPasted} placeholder={WAYS[role].paste} accessibilityLabel="Paste the link" autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={paste} style={styles.field} />
        {pasted.trim() ? <Button label="Connect" look={ButtonLook.Secondary} disabled={attempt === Attempt.Busy} onPress={paste} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  column: { gap: space.s3 },
  help: { ...type.body, color: color.text2 },
  status: { ...type.body, color: color.text2 },
  problem: { color: color.statusInk },
  dot: { width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: color.offline },
  on: { backgroundColor: color.accent },
  field: { backgroundColor: color.tile },
  camera: { height: CAMERA_HEIGHT, borderRadius: radius.lg, overflow: 'hidden' }
});
