import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { ChevronLeft, ScanLine } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { WaveMood } from '../../../../packages/pixel-wave/src/wave';
import { useApp } from '../../app-state';
import { API_BASE } from '../../config';
import { Attempt, useAttach } from '../../start/use-attach';
import { TAP, color, face, radius, space, type } from '../../theme';
import { Button, ButtonLook } from '../Button';
import { CommandLine } from '../CommandLine';
import { Field } from '../kit/Inputs';
import { PixelWave } from '../pixel/PixelWave';
import { CAMERA_ASK, CLOUD_LINE, DONE_NOTE, DONE_TITLE, PASTE_LINE, PASTE_PLACEHOLDER, SCAN_NOTE, SCAN_TITLE, STEPS, TERMINAL_COMMAND, TERMINAL_STEP, TITLE, WAY_LABEL, Way } from './pair-words';
import { SIGN_IN_FIRST } from '../../transport/pair-flow';
import { parsePairing } from '../../transport/host-pair';
import { CodeSource, JoinEnd, TakeAction, joinEndOf, takeActionOf } from './take';

const STAGE = { width: 390, height: 330, cx: 195, cy: 165 };
const CAMERA_SIZE = 300;
const ICON = 20;

enum Mode {
  Intro = 'intro',
  Scanning = 'scanning',
  Pasting = 'pasting'
}

export enum CloudWay {
  Offered = 'offered',
  Hidden = 'hidden'
}

function Back() {
  return (
    <Pressable style={styles.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Back">
      <ChevronLeft size={ICON} color={color.text} />
    </Pressable>
  );
}

function Tabs({ way, onPick }: { way: Way; onPick: (next: Way) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {Object.values(Way).map((each) => (
        <Pressable key={each} style={[styles.tab, each === way && styles.tabOn]} onPress={() => onPick(each)} accessibilityRole="tab" accessibilityState={{ selected: each === way }}>
          <Text style={[styles.tabText, each === way && styles.tabTextOn]}>{WAY_LABEL[each]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Steps({ way }: { way: Way }) {
  return (
    <View style={styles.steps}>
      {STEPS[way].map((line, at) => (
        <View key={line}>
          <View style={styles.step}>
            <Text style={styles.stepNumber}>{at + 1}</Text>
            <Text style={styles.stepText}>{line}</Text>
          </View>
          {way === Way.Terminal && at === TERMINAL_STEP ? <CommandLine command={TERMINAL_COMMAND} /> : null}
        </View>
      ))}
    </View>
  );
}

export function PairScreen({ link = null, why = '', cloud = CloudWay.Offered }: { link?: string | null; why?: string; cloud?: CloudWay }) {
  const { linked, session, joinOwnComputer } = useApp();
  const signedIn = session !== null;
  const { attempt, note, attach, attachCode, say, clear } = useAttach();
  const [mode, setMode] = useState(Mode.Intro);
  const [way, setWay] = useState(Way.App);
  const [pasted, setPasted] = useState('');
  const [permission, askPermission] = useCameraPermissions();

  const take = async (text: string, from: CodeSource) => {
    setMode(Mode.Intro);
    const action = takeActionOf(text, API_BASE, signedIn, from);
    if (action === TakeAction.Pair) {
      void attach(parsePairing(text)!);
      return;
    }

    if (action === TakeAction.Attach) {
      void attachCode(text);
      return;
    }

    if (action === TakeAction.SignIn) {
      say(SIGN_IN_FIRST);
      return;
    }

    const connected = await joinOwnComputer();
    if (joinEndOf(connected) === JoinEnd.Home) {
      router.replace('/');
    }
  };

  useEffect(() => {
    if (!link || attempt === Attempt.Done) {
      return;
    }

    void take(link, CodeSource.Link);
  }, [link, signedIn]);

  const scan = () => {
    clear();
    setMode(Mode.Scanning);
    permission?.granted || void askPermission();
  };

  const scanned = ({ data }: { data: string }) => {
    void take(data, CodeSource.Scan);
  };

  const connect = () => {
    void take(pasted, CodeSource.Scan);
  };

  if (attempt === Attempt.Done) {
    return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <PixelWave stage={STAGE} mood={WaveMood.Done} />
          <Text style={styles.title}>{DONE_TITLE}</Text>
          <Text style={styles.note}>{DONE_NOTE}</Text>
          <Text style={styles.computer}>{linked.at(-1)?.label}</Text>
        </ScrollView>
        <View style={styles.actions}>
          <Button label="open" onPress={() => router.replace('/')} />
        </View>
      </View>
    );
  }

  if (mode === Mode.Scanning) {
    return (
      <View style={styles.screen}>
        <Back />
        <View style={styles.scanBody}>
          <View style={styles.camera}>
            {permission?.granted ? <CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={scanned} /> : <Button label={CAMERA_ASK} onPress={() => void askPermission()} />}
          </View>
          <Text style={styles.title}>{SCAN_TITLE}</Text>
          <Text style={styles.note}>{SCAN_NOTE}</Text>
        </View>
        <View style={styles.actions}>
          <Button label={PASTE_LINE} look={ButtonLook.Plain} onPress={() => setMode(Mode.Pasting)} />
        </View>
      </View>
    );
  }

  if (mode === Mode.Pasting) {
    return (
      <View style={styles.screen}>
        <Back />
        <View style={styles.scanBody}>
          <Text style={styles.title}>{PASTE_LINE}</Text>
          <Field value={pasted} onChangeText={setPasted} placeholder={PASTE_PLACEHOLDER} accessibilityLabel="Paste the link" autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={connect} style={styles.field} />
        </View>
        <View style={styles.actions}>
          <Button label="Connect" disabled={!pasted.trim()} onPress={connect} />
          <Button label="scan the code" look={ButtonLook.Plain} onPress={scan} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Back />
      <ScrollView contentContainerStyle={styles.content}>
        <PixelWave stage={STAGE} />
        <Text style={styles.title}>{TITLE}</Text>
        <Tabs way={way} onPick={setWay} />
        <Steps way={way} />
        {note || why ? <Text style={[styles.status, attempt !== Attempt.Busy && styles.problem]} accessibilityRole="alert">{note || why}</Text> : null}
      </ScrollView>
      <View style={styles.actions}>
        <Button label={attempt === Attempt.Expired ? 'scan a new code' : 'scan the code'} icon={<ScanLine size={ICON} color={color.primaryInk} />} disabled={attempt === Attempt.Busy} onPress={scan} />
        {cloud === CloudWay.Offered ? <Button label={CLOUD_LINE} look={ButtonLook.Plain} onPress={() => router.replace('/projects')} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  back: { position: 'absolute', zIndex: 1, top: space.s12, left: space.s4, width: TAP, height: TAP, borderRadius: radius.full, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  content: { alignItems: 'center', gap: space.s4, paddingBottom: space.s4 },
  title: { ...type.large, textAlign: 'center' },
  note: { ...type.body, color: color.text2, textAlign: 'center', paddingHorizontal: space.gutter },
  computer: { ...type.title, color: color.text },
  tabs: { flexDirection: 'row', padding: space.s1, borderRadius: radius.full, backgroundColor: color.card },
  tab: { paddingHorizontal: space.s6, minHeight: TAP, justifyContent: 'center', borderRadius: radius.full },
  tabOn: { backgroundColor: color.tile },
  tabText: { ...type.body, color: color.text3 },
  tabTextOn: { color: color.bright },
  steps: { alignSelf: 'stretch', gap: space.s4, paddingHorizontal: space.gutter },
  step: { flexDirection: 'row', gap: space.s4, alignItems: 'baseline' },
  stepNumber: { ...type.small, color: color.text3, width: space.s4 },
  stepText: { ...type.body, color: color.bright, flex: 1 },
  status: { ...type.body, color: color.text2, paddingHorizontal: space.gutter, textAlign: 'center' },
  problem: { color: color.errorInk },
  scanBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4 },
  camera: { width: CAMERA_SIZE, height: CAMERA_SIZE, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 3, borderColor: color.primary, justifyContent: 'center', backgroundColor: color.black },
  field: { alignSelf: 'stretch', marginHorizontal: space.gutter, backgroundColor: color.tile },
  actions: { gap: space.s2, paddingHorizontal: space.gutter, paddingBottom: space.s8 }
});
