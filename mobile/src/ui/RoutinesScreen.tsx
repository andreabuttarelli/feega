import { CalendarClock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { color, space, type } from '../theme';
import { useTransport } from '../transport/context';
import type { Routine } from '../transport/types';
import { ListStates } from './ListStates';
import { SheetGroup, SheetNote, SheetRow } from './SheetRow';
import { useLoad } from './use-load';

const ICON = 18;

const ASK_LINE = 'Ask your agent in chat to change this list.';
const EMPTY_LINE = 'No routines yet. Ask your agent to set one up.';

export function useRoutines(thread: string, project: string) {
  const transport = useTransport();
  const found = useLoad(() => transport.routines(thread, project), [] as Routine[], [transport, thread, project]);
  const [switched, setSwitched] = useState<Routine[] | null>(null);
  const [failure, setFailure] = useState('');

  const enable = (routine: Routine, enabled: boolean) => {
    setFailure('');
    transport.setRoutine(thread, routine.id, enabled, project).then(setSwitched, (error) => setFailure(String(error.message ?? error)));
  };

  return { ...found, rows: switched ?? found.data, failure, enable };
}

type Props = { routines: ReturnType<typeof useRoutines>; onOpen: (id: string) => void; onAsk: () => void };

export function RoutineList({ routines, onOpen, onAsk }: Props) {
  const { state, error, reload, rows } = routines;

  return (
    <>
      <ListStates state={state} error={error} empty={false} emptyText="" onRetry={reload} />
      {rows.length > 0 && (
        <SheetGroup>
          {rows.map((row) => (
            <SheetRow key={row.id} lead={<CalendarClock size={ICON} color={color.text2} />} title={row.name} note={`${row.trigger} · ${row.enabled ? 'on' : 'off'}`} chevron onPress={() => onOpen(row.id)} />
          ))}
        </SheetGroup>
      )}
      {state === 'ready' && rows.length === 0 && (
        <>
          <SheetNote text={EMPTY_LINE} />
          <SheetRow title="Ask your agent" onPress={onAsk} />
        </>
      )}
      {rows.length > 0 && <SheetNote text={ASK_LINE} />}
    </>
  );
}

export function RoutineDetail({ routine, failure, onSwitch }: { routine: Routine; failure: string; onSwitch: (enabled: boolean) => void }) {
  const last = routine.history[0];

  return (
    <View style={styles.detail}>
      <View style={styles.switch}>
        <Text style={styles.label}>Turned on</Text>
        <Switch value={routine.enabled} onValueChange={onSwitch} accessibilityLabel={`${routine.name} turned on`} />
      </View>
      {failure ? <Text style={styles.failure}>{failure}</Text> : null}
      <Text style={styles.prompt}>{routine.prompt}</Text>
      <Text style={styles.meta}>{routine.trigger} · {routine.agent} · {routine.model}</Text>
      <Text style={styles.meta}>{routine.runsToday} of {routine.runsPerDay} runs today</Text>
      {last ? <Text style={styles.meta}>Last run: {last.outcome}{last.note ? `. ${last.note}` : ''}</Text> : null}
      {routine.enabled && routine.needsHost ? <Text style={styles.meta}>Needs a computer that stays on.</Text> : null}
      <SheetNote text={ASK_LINE} />
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { gap: space.s2 },
  switch: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  label: type.body,
  prompt: { ...type.body, color: color.text2 },
  meta: { ...type.small, color: color.text3 },
  failure: { ...type.small, color: color.errorInk }
});
