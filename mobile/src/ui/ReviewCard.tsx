import { Check, Maximize2, Undo2, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feel, feel } from '../haptics';
import { changeLine } from '../state/change-line';
import { ACT_WORDS, Act, Phase, type Doing } from '../state/review';
import { useTransport } from '../transport/context';
import { ProposalState, Verdict, type Direction, type DirectionSet, type Transport } from '../transport/types';
import { TAP, color, face, font, leading, radius, space, type } from '../theme';
import { BeforeAfter } from './BeforeAfter';
import { PicturePair } from './Pictures';
import { hasPictures, usePictures } from './use-pictures';

const SETTLED: Record<Exclude<ProposalState, ProposalState.Ready>, string> = {
  [ProposalState.Accepted]: 'Applied to your project',
  [ProposalState.Discarded]: 'Discarded',
  [ProposalState.Redoing]: 'Asked for another version'
};

const RUN: Record<Act, (transport: Transport, id: string) => Promise<void>> = {
  [Act.Accept]: (transport, id) => transport.decide(id, Verdict.Accept),
  [Act.Discard]: (transport, id) => transport.decide(id, Verdict.Discard),
  [Act.Undo]: (transport, id) => transport.undo(id)
};

const PAIR_MAX = 420;
const IDLE: Doing = { phase: Phase.Idle };

function CardPictures({ id, title }: { id: string; title: string }) {
  const { shots, retry } = usePictures(id);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable style={({ pressed }) => [styles.pictures, pressed && styles.pressed]} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Compare before and after: ${title}`}>
        <PicturePair shots={shots} />
        <View style={styles.expand} pointerEvents="none">
          <Maximize2 size={16} color={color.text} />
        </View>
      </Pressable>
      {open && <BeforeAfter title={title} shots={shots} onRetry={retry} onClose={() => setOpen(false)} />}
    </>
  );
}

type ActionsProps = { direction: Direction; doing: Doing; onAct: (act: Act) => void };

function Actions({ direction, doing, onAct }: ActionsProps) {
  const mine = doing.phase !== Phase.Idle && doing.id === direction.id;
  const busy = doing.phase === Phase.Pending;

  if (mine && busy) {
    return (
      <View style={styles.status} accessible accessibilityLiveRegion="polite" accessibilityLabel={ACT_WORDS[doing.act].pending}>
        <ActivityIndicator color={color.text2} />
        <Text style={styles.settled}>{ACT_WORDS[doing.act].pending}</Text>
      </View>
    );
  }

  if (mine && doing.phase === Phase.Failed) {
    return (
      <View style={styles.failed}>
        <Text style={styles.failure} accessibilityRole="alert">{ACT_WORDS[doing.act].failed} {doing.reason}</Text>
        <Pressable style={styles.secondary} onPress={() => onAct(doing.act)} accessibilityRole="button" accessibilityLabel="Try again">
          <Text style={styles.secondaryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  if (direction.state === ProposalState.Ready) {
    return (
      <View style={styles.actions}>
        <Pressable style={[styles.circle, busy && styles.dim]} disabled={busy} onPress={() => onAct(Act.Discard)} accessibilityRole="button" accessibilityLabel={`Discard ${direction.name}`}>
          <X size={16} color={color.text2} />
        </Pressable>
        <Pressable style={[styles.primary, busy && styles.dim]} disabled={busy} onPress={() => onAct(Act.Accept)} accessibilityRole="button" accessibilityLabel={`Apply ${direction.name}`}>
          <Check size={16} color={color.primaryInk} />
          <Text style={styles.primaryText}>Apply changes</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.status}>
      <Text style={styles.settled}>{SETTLED[direction.state]}</Text>
      {direction.state !== ProposalState.Redoing && (
        <Pressable style={[styles.secondary, busy && styles.dim]} disabled={busy} onPress={() => onAct(Act.Undo)} accessibilityRole="button" accessibilityLabel={`Undo ${direction.name}`}>
          <Undo2 size={16} color={color.text} />
          <Text style={styles.secondaryText}>Undo</Text>
        </Pressable>
      )}
    </View>
  );
}

export function ReviewCard({ set }: { set: DirectionSet }) {
  const transport = useTransport();
  const [picked, setPicked] = useState(set.directions[0].id);
  const [doing, setDoing] = useState<Doing>(IDLE);
  const direction = set.directions.find((one) => one.id === picked) ?? set.directions[0];
  const { id } = direction;
  const about = [direction.agent, direction.route, changeLine(direction).files].filter(Boolean).join(' · ');

  const act = (next: Act) => {
    setDoing({ phase: Phase.Pending, id, act: next });
    RUN[next](transport, id).then(
      () => (feel(Feel.Success), setDoing(IDLE)),
      (error: Error) => setDoing({ phase: Phase.Failed, id, act: next, reason: error.message })
    );
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">{set.title}</Text>
      <Text style={styles.why}>{about}</Text>
      {set.directions.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.names} accessibilityRole="tablist">
          {set.directions.map((one) => (
            <Pressable key={one.id} style={[styles.name, one.id === id && styles.nameOn]} onPress={() => setPicked(one.id)} accessibilityRole="tab" accessibilityLabel={one.name} accessibilityState={{ selected: one.id === id }}>
              {one.state === ProposalState.Accepted && <Check size={14} color={color.text} />}
              <Text style={styles.nameText} numberOfLines={1}>{one.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {(direction.state === ProposalState.Ready || hasPictures(id)) && <CardPictures key={id} id={id} title={direction.name} />}
      <Actions direction={direction} doing={doing} onAct={act} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', gap: space.s3, padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card },
  title: { color: color.text, fontFamily: face.strong, fontSize: font.body, lineHeight: leading.b },
  why: { color: color.text2, fontFamily: face.body, fontSize: font.label },
  names: { gap: space.s2 },
  name: { height: TAP, flexDirection: 'row', alignItems: 'center', gap: space.s1, paddingHorizontal: space.s4, borderRadius: radius.full, borderWidth: 1, borderColor: color.divider },
  nameOn: { borderColor: color.text, backgroundColor: color.tile },
  nameText: { ...type.label },
  pictures: { width: '100%', maxWidth: PAIR_MAX, alignSelf: 'center' },
  pressed: { opacity: 0.7 },
  expand: { position: 'absolute', top: space.s2, right: space.s2, width: space.s8, height: space.s8, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.scrim },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  circle: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.inputHover },
  primary: { flex: 1, height: TAP, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, borderRadius: radius.full, backgroundColor: color.primary },
  primaryText: { color: color.primaryInk, fontSize: font.body, fontFamily: face.strong },
  secondary: { height: TAP, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s2, paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.tile },
  secondaryText: { color: color.text, fontSize: font.label, fontFamily: face.strong },
  dim: { opacity: 0.5 },
  status: { minHeight: TAP, flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  settled: { flex: 1, color: color.text2, fontFamily: face.body, fontSize: font.label },
  failed: { gap: space.s2 },
  failure: { color: color.statusInk, fontFamily: face.body, fontSize: font.label, lineHeight: leading.m }
});
