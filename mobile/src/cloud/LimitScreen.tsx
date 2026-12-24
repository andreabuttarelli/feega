import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { FULL_REACH, Surface, balanceOf, screenOf, type LimitPayload } from '../../../packages/cloud-limit/src';
import { WaveMood } from '../../../packages/pixel-wave/src/wave';
import { PixelBar } from '../editor/PixelBar';
import { barLayout, stageOf } from '../editor/opening';
import { face } from '../theme';
import { useBilling } from '../purchases/billing';
import { PixelWave } from '../ui/pixel/PixelWave';

const BACKGROUND = '#0b0b0b';
const INK = '#f1efe9';
const MUTED = '#a09b92';
const QUIET = '#8b877f';
const BACK_FILL = '#1b1b1b';
const ROW_FILL = '#121212';
const MACHINE_FILL = '#161616';
const STOP_FILL = '#242424';
const ORANGE = '#ff5100';
const ORANGE_LOW = '#7a2d0a';
const PAYWALL = '/paywall';
const BACK_SIZE = 44;
const CROWN_HEIGHT = 150;
const VIGNETTE_WIDTH = 260;
const CROWN_SCALE = 0.5;
const TITLE_CHARS = 19;
const LEAD_CHARS = 38;

type Props = { payload: LimitPayload; onLeave: () => void; onStop: (projectId: string) => void };

export function LimitScreen({ payload, onLeave, onStop }: Props) {
  const { width } = useWindowDimensions();
  const { packages } = useBilling();
  const screen = screenOf({ payload, surface: Surface.App, nowMs: Date.now() });
  const { left } = barLayout(width);
  const stage = stageOf(width);
  const storePrice = packages.find((one) => one.product.identifier === screen.offer?.storeProduct)?.product.priceString;
  const gives = screen.offer ? [storePrice ? `${storePrice} a month` : null, screen.offer.gives].filter(Boolean).join(', ') : '';

  const seePlans = () => {
    onLeave();
    router.push(PAYWALL);
  };

  return (
    <View style={styles.root}>
      <Pressable style={styles.back} onPress={onLeave} accessibilityRole="button" accessibilityLabel="Back to projects">
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M15 5l-7 7 7 7" />
        </Svg>
      </Pressable>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingHorizontal: left }]}>
        <View style={styles.crown} pointerEvents="none">
          <View style={{ width: stage.width, height: stage.height, transform: [{ scale: CROWN_SCALE }] }}>
            <PixelWave stage={stage} mood={WaveMood.Done} />
          </View>
          <Svg style={styles.vignette} width={VIGNETTE_WIDTH} height={CROWN_HEIGHT}>
            <Defs>
              <RadialGradient id="vignette" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor={BACKGROUND} stopOpacity={0} />
                <Stop offset="0.5" stopColor={BACKGROUND} stopOpacity={0} />
                <Stop offset="0.9" stopColor={BACKGROUND} stopOpacity={1} />
              </RadialGradient>
            </Defs>
            <Rect width={VIGNETTE_WIDTH} height={CROWN_HEIGHT} fill="url(#vignette)" />
          </Svg>
        </View>

        <Text style={styles.title}>{balanceOf(screen.title, TITLE_CHARS)}</Text>
        <Text style={styles.lead}>{balanceOf(screen.lead, LEAD_CHARS)}</Text>

        {screen.bar ? (
          <View style={styles.barBlock}>
            <View style={styles.bar}>
              <PixelBar screenWidth={width} fraction={screen.bar.fraction * FULL_REACH} moving={false} />
            </View>
            <Text style={styles.used}>{screen.bar.label}</Text>
          </View>
        ) : null}

        {screen.frees ? <Text style={styles.frees}>{screen.frees}</Text> : null}

        {screen.rows.length ? (
          <View style={styles.rows}>
            {screen.rowsTitle ? <Text style={styles.heading}>{screen.rowsTitle}</Text> : null}
            {screen.rows.map((row) => (
              <View key={row.name} style={styles.row}>
                <View style={[styles.fill, { width: `${row.fraction * 100}%` }]} />
                <Text style={styles.name}>{row.name}</Text>
                <Text style={styles.time}>{row.time}</Text>
              </View>
            ))}
            {screen.more ? <Text style={styles.heading}>{screen.more}</Text> : null}
          </View>
        ) : null}

        {screen.running.length ? (
          <View style={styles.machines}>
            {screen.running.map((machine) => (
              <View key={machine.projectId} style={styles.machine}>
                <Text style={styles.machineName}>{machine.name}</Text>
                <Pressable style={styles.stop} onPress={() => onStop(machine.projectId)} accessibilityRole="button" accessibilityLabel={`Stop ${machine.name}`}>
                  <Text style={styles.stopText}>Stop</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.actions}>
          {screen.offer ? (
            <>
              <Pressable style={styles.buy} onPress={seePlans} accessibilityRole="button" accessibilityLabel={screen.offer.label}>
                <Text style={styles.buyText}>{screen.offer.label}</Text>
              </Pressable>
              <Text style={styles.note}>{gives}</Text>
            </>
          ) : null}
          {screen.ask ? <Text style={styles.note}>{balanceOf(screen.ask, LEAD_CHARS)}</Text> : null}
          {screen.support ? <Text style={styles.note}>{screen.support}</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BACKGROUND },
  back: { position: 'absolute', top: 12, left: 14, zIndex: 2, width: BACK_SIZE, height: BACK_SIZE, borderRadius: BACK_SIZE / 2, backgroundColor: BACK_FILL, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingTop: 44, paddingBottom: 20 },
  crown: { height: CROWN_HEIGHT, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  vignette: { position: 'absolute', alignSelf: 'center', top: 0 },
  title: { fontFamily: face.body, fontSize: 34, lineHeight: 35, letterSpacing: -1.53, color: INK, textAlign: 'center' },
  lead: { marginTop: 14, fontFamily: face.body, fontSize: 16.5, lineHeight: 23, color: MUTED, textAlign: 'center' },
  barBlock: { marginTop: 20, gap: 10 },
  bar: { alignItems: 'center' },
  used: { fontFamily: face.body, fontSize: 16.5, lineHeight: 23, color: INK },
  frees: { marginTop: 6, fontFamily: face.body, fontSize: 15, lineHeight: 21, color: MUTED },
  rows: { marginTop: 16, gap: 6 },
  heading: { fontFamily: face.body, fontSize: 14, lineHeight: 20, color: QUIET },
  row: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 10, backgroundColor: ROW_FILL, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: ORANGE_LOW },
  name: { fontFamily: face.body, fontSize: 15.5, color: INK },
  time: { fontFamily: face.mono, fontSize: 14, color: INK },
  machines: { marginTop: 20, gap: 8 },
  machine: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8, borderRadius: 14, backgroundColor: MACHINE_FILL },
  machineName: { fontFamily: face.body, fontSize: 16, color: INK },
  stop: { minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: STOP_FILL },
  stopText: { fontFamily: face.body, fontSize: 16, color: INK },
  actions: { marginTop: 20, gap: 8 },
  buy: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: ORANGE },
  buyText: { fontFamily: face.strong, fontSize: 17, color: '#ffffff' },
  note: { fontFamily: face.body, fontSize: 14.5, lineHeight: 20, color: QUIET, textAlign: 'center' }
});
