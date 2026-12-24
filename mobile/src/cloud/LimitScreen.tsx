import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Surface, screenOf, type LimitPayload } from '../../../packages/cloud-limit/src';
import { barCells, stageOf } from '../editor/opening';
import { useBilling } from '../purchases/billing';
import { PixelWave } from '../ui/pixel/PixelWave';
import { color, radius, space, type } from '../theme';
import { Button, ButtonLook } from '../ui/Button';

const CROWN_HEIGHT = 170;
const CROWN_WIDTH = 200;
const BACK_SIZE = 44;

const CELLS = 24;
const CELL_HEIGHT = 12;
const CELL_GAP = 3;
const EMPTY_CELL = '#222222';
const PAYWALL = '/paywall';

type Props = { payload: LimitPayload; onLeave: () => void; onStop: (projectId: string) => void };

export function LimitScreen({ payload, onLeave, onStop }: Props) {
  const { width } = useWindowDimensions();
  const { packages } = useBilling();
  const screen = screenOf({ payload, surface: Surface.App, nowMs: Date.now() });
  const filled = screen.bar ? barCells(screen.bar.fraction, CELLS) : 0;
  const stage = { ...stageOf(Math.min(width, CROWN_WIDTH)), height: CROWN_HEIGHT, cy: CROWN_HEIGHT / 2 };
  const storePrice = packages.find((one) => one.product.identifier === screen.offer?.storeProduct)?.product.priceString;
  const gives = screen.offer ? [storePrice ? `${storePrice} a month` : null, screen.offer.gives].filter(Boolean).join(', ') : '';

  const seePlans = () => {
    onLeave();
    router.push(PAYWALL);
  };

  return (
    <View style={styles.root}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to projects" onPress={onLeave} style={styles.back}>
        <Text style={styles.arrow}>‹</Text>
      </Pressable>

      <ScrollView contentContainerStyle={styles.body}>
        <PixelWave stage={stage} />
        <Text style={styles.title}>{screen.title}</Text>
        <Text style={styles.lead}>{screen.lead}</Text>

        {screen.bar ? (
          <View style={styles.full}>
            <View style={styles.bar} accessibilityRole="progressbar" accessibilityLabel={screen.bar.label}>
              {Array.from({ length: CELLS }, (_, at) => (
                <View key={at} style={[styles.cell, { backgroundColor: at < filled ? color.primary : EMPTY_CELL }]} />
              ))}
            </View>
            <Text style={styles.used}>{screen.bar.label}</Text>
          </View>
        ) : null}

        {screen.frees ? <Text style={[styles.note, styles.left]}>{screen.frees}</Text> : null}

        {screen.rows.length ? (
          <View style={styles.full}>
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

        {screen.running.map((machine) => (
          <View key={machine.projectId} style={[styles.machine, styles.full]}>
            <Text style={styles.name}>{machine.name}</Text>
            <Button label="Stop" look={ButtonLook.Secondary} onPress={() => onStop(machine.projectId)} />
          </View>
        ))}

        <View style={[styles.actions, styles.full]}>
          {screen.offer ? (
            <>
              <Button label={screen.offer.label} onPress={seePlans} />
              <Text style={styles.gives}>{gives}</Text>
            </>
          ) : null}
          {screen.ask ? <Text style={styles.gives}>{screen.ask}</Text> : null}
          {screen.support ? <Text style={styles.gives}>{screen.support}</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignSelf: 'stretch', backgroundColor: color.panel },
  back: { position: 'absolute', top: space.s2, left: space.s3, zIndex: 2, width: BACK_SIZE, height: BACK_SIZE, borderRadius: radius.full, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  arrow: { ...type.title, lineHeight: BACK_SIZE - 6 },
  body: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: space.s3, paddingHorizontal: space.gutter, paddingVertical: space.s6 },
  full: { alignSelf: 'stretch', gap: space.s2 },
  title: { ...type.large, textAlign: 'center' },
  lead: { ...type.body, color: color.text2, textAlign: 'center' },
  bar: { flexDirection: 'row', gap: CELL_GAP, alignSelf: 'stretch', marginTop: space.s3 },
  cell: { flex: 1, height: CELL_HEIGHT, borderRadius: radius.sm },
  used: { ...type.body },
  left: { alignSelf: 'stretch', textAlign: 'left' },
  note: { ...type.small, color: color.text2, textAlign: 'center' },
  heading: { ...type.small, color: color.text3 },
  row: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.s3, borderRadius: radius.md, backgroundColor: '#121212', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: '#7a2d0a' },
  name: { ...type.body, flex: 1 },
  time: { ...type.mono },
  machine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s3 },
  actions: { marginTop: space.s3 },
  gives: { ...type.small, color: color.text3, textAlign: 'center' }
});
