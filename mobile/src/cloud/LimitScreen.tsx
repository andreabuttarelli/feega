import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Surface, Tail, screenOf, type LimitPayload } from '../../../packages/cloud-limit/src';
import { barCells } from '../editor/opening';
import { color, radius, space, type } from '../theme';
import { Button, ButtonLook } from '../ui/Button';

const CELLS = 24;
const CELL_HEIGHT = 12;
const CELL_GAP = 3;
const EMPTY_CELL = '#222222';
const PAYWALL = '/paywall';

type Props = { payload: LimitPayload; onLeave: () => void; onStop: (projectId: string) => void };

export function LimitScreen({ payload, onLeave, onStop }: Props) {
  const screen = screenOf({ payload, surface: Surface.App, nowMs: Date.now() });
  const filled = screen.bar ? barCells(screen.bar.fraction, CELLS) : 0;

  const seePlans = () => {
    onLeave();
    router.push(PAYWALL);
  };

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={styles.title}>{screen.title}</Text>
      <Text style={styles.lead}>{screen.lead}</Text>

      {screen.bar ? (
        <>
          <View style={styles.bar} accessibilityRole="progressbar" accessibilityLabel={screen.bar.label}>
            {Array.from({ length: CELLS }, (_, at) => (
              <View key={at} style={[styles.cell, { backgroundColor: at < filled ? color.primary : EMPTY_CELL }]} />
            ))}
          </View>
          <Text style={styles.used}>{screen.bar.label}</Text>
        </>
      ) : null}

      {screen.top ? <Text style={styles.note}>{screen.top}</Text> : null}
      {screen.frees ? <Text style={styles.frees}>{screen.frees}</Text> : null}

      {screen.running.map((machine) => (
        <View key={machine.projectId} style={styles.machine}>
          <Text style={styles.machineName}>{machine.name}</Text>
          <Button label="Stop" look={ButtonLook.Secondary} onPress={() => onStop(machine.projectId)} />
        </View>
      ))}

      <View style={styles.actions}>
        {screen.offer ? (
          <>
            <Button label={screen.offer.label} onPress={seePlans} />
            <Text style={styles.gives}>{screen.offer.gives}</Text>
          </>
        ) : null}
        {screen.ask ? <Text style={styles.note}>{screen.ask}</Text> : null}
        {screen.support ? <Text style={styles.note}>{screen.support}</Text> : null}
        {screen.tail.includes(Tail.Back) ? <Button label="Back to projects" look={ButtonLook.Secondary} onPress={onLeave} /> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1, justifyContent: 'flex-end', gap: space.s3, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  title: { ...type.large, textAlign: 'center' },
  lead: { ...type.body, color: color.text2, textAlign: 'center' },
  bar: { flexDirection: 'row', gap: CELL_GAP, alignSelf: 'stretch', marginTop: space.s3 },
  cell: { flex: 1, height: CELL_HEIGHT, borderRadius: radius.sm },
  used: { ...type.body },
  note: { ...type.small, color: color.text2 },
  frees: { ...type.body },
  machine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s3 },
  machineName: { ...type.body, flex: 1 },
  actions: { gap: space.s3, marginTop: space.s3 },
  gives: { ...type.small, color: color.text3, textAlign: 'center' }
});
