import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { Phase } from '../state/review';
import { FEEGO } from '../state/speaker';
import { ChatStatus } from '../state/status';
import { color, radius, space, type } from '../theme';
import { ItemKind, ProposalState, ToolState, type Direction, type Item } from '../transport/types';
import { ChatHead } from './ChatHead';
import { HIDDEN_FROM_READERS } from './hidden';
import { useMoving } from './pixel/use-moving';
import { Actions } from './ReviewCard';
import { ItemRow } from './rows/registry';

const FADE_MS = 320;
const PAGE_ASPECT = 1080 / 1440;
const PROJECT = 'nove-store';
const EXAMPLE = 'Example: you ask Feego to change your page, you see it, then you apply or undo it';

const PAGE = {
  before: require('../../assets/first-run/before.webp'),
  after: require('../../assets/first-run/after.webp')
};

const ASK: Item = { kind: ItemKind.User, text: 'Make the new collection the hero.' };

const step = (title: string): Item => ({ kind: ItemKind.Tool, tool: { id: title, title, state: ToolState.Running, kind: 'edit', diffs: [], command: null, parent: null } });

const READING = step('Reading the home page');
const EDITING = step('Editing the home page');

const DONE: Item = { kind: ItemKind.Agent, text: 'Done. Have a look.' };

const CHANGE = { id: 'first', name: 'the new hero', state: ProposalState.Ready } as Direction;

enum Beat {
  Reading,
  Editing,
  Ready,
  Applied
}

type Look = { ms: number; status: ChatStatus; changed: boolean; said: Item; review: ProposalState | null };

const BEATS: Record<Beat, Look> = {
  [Beat.Reading]: { ms: 1600, status: ChatStatus.Working, changed: false, said: READING, review: null },
  [Beat.Editing]: { ms: 2000, status: ChatStatus.Working, changed: false, said: EDITING, review: null },
  [Beat.Ready]: { ms: 3400, status: ChatStatus.Idle, changed: true, said: DONE, review: ProposalState.Ready },
  [Beat.Applied]: { ms: 2600, status: ChatStatus.Idle, changed: true, said: DONE, review: ProposalState.Accepted }
};

const COUNT = Object.keys(BEATS).length;

function Fade({ shown, style, children }: { shown: boolean; style?: object; children: ReactNode }) {
  const opacity = useRef(new Animated.Value(shown ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(opacity, { toValue: shown ? 1 : 0, duration: FADE_MS, useNativeDriver: true }).start();
  }, [shown]);

  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

export function FirstChat() {
  const moving = useMoving();
  const [beat, setBeat] = useState(Beat.Reading);
  const { status, changed, said, review, ms } = BEATS[moving ? beat : Beat.Ready];
  const [width, setWidth] = useState(0);
  const shot = { width, height: width / PAGE_ASPECT };

  useEffect(() => {
    if (!moving) {
      return;
    }

    const timer = setTimeout(() => setBeat((current) => (current + 1) % COUNT), ms);

    return () => clearTimeout(timer);
  }, [moving, beat]);

  return (
    <View style={styles.fill} accessible accessibilityLabel={EXAMPLE}>
      <View style={styles.chat} pointerEvents="none" {...HIDDEN_FROM_READERS}>
        <View style={styles.head}>
          <ChatHead speaker={FEEGO} project={PROJECT} status={status} onPress={() => undefined} />
        </View>
        <ItemRow item={ASK} rowKey="ask" />
        <View style={styles.page} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          <Image source={PAGE.before} style={[styles.shot, shot]} />
          <Fade shown={changed} style={styles.over}>
            <Image source={PAGE.after} style={[styles.shot, shot]} />
          </Fade>
          <Text style={styles.tag}>{changed ? 'After' : 'Before'}</Text>
        </View>
        <View style={styles.answer}><ItemRow item={said} rowKey="said" /></View>
        <Fade shown={review !== null} style={styles.review}>
          <Actions direction={{ ...CHANGE, state: review ?? ProposalState.Ready }} doing={{ phase: Phase.Idle }} onAct={() => undefined} />
        </Fade>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  chat: { flex: 1, gap: space.s2, paddingBottom: space.s3 },
  head: { alignSelf: 'center' },
  page: { flex: 1, minHeight: 160, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: color.card },
  shot: { position: 'absolute', top: 0, left: 0 },
  over: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  tag: { ...type.label, position: 'absolute', right: space.s2, bottom: space.s2, overflow: 'hidden', paddingHorizontal: space.s3, paddingVertical: space.s1, borderRadius: radius.full, color: color.bright, backgroundColor: color.scrim },
  answer: { height: 44, justifyContent: 'center' },
  review: { minHeight: 44 }
});
