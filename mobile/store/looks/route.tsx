import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CardDetails } from '../../src/ui/deck/CardDetails';
import { DeckEnd } from '../../src/ui/deck/DeckEnd';
import { Decision } from '../../../packages/swipe-model/src';
import { DeckView, Mode } from '../../src/ui/deck/DeckView';
import { Look } from '../../src/ui/deck/Looks';
import { DETAIL_ROWS, MEASURED_MS, Shots, TALLY, TOOK, outsideCard, pageCard, problemCard, workCard } from './fixtures';
import Chats from '../../app/(tabs)/index';

const INSETS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const HALF_SWIPE_PX = 92;
const noop = () => undefined;

function Play({ look }: { look: Look }) {
  const cards = [problemCard, outsideCard, workCard, pageCard(Shots.Ready)];
  const [at, setAt] = useState(0);
  const [asking, setAsking] = useState(false);
  const [tally, setTally] = useState({ applied: 0, sent: 0, declined: 0, later: 0 });

  if (at >= cards.length) {
    return <DeckEnd tally={tally} tookLabel={null} onDone={noop} width={390} height={844} />;
  }

  const card = cards[at];
  const next = () => (setAsking(false), setAt(at + 1));
  const count = (key: 'applied' | 'sent' | 'declined') => setTally({ ...tally, [key]: tally[key] + 1 });
  const decide = (decision: Decision) => {
    if (decision === Decision.No) {
      count('declined');
      next();

      return;
    }
    if (card.kind === 'outside') {
      setAsking(true);

      return;
    }

    count('applied');
    next();
  };

  return (
    <DeckView
      key={at}
      look={look}
      cards={cards.slice(at)}
      at={at}
      total={cards.length}
      measuredMs={MEASURED_MS}
      mode={asking ? Mode.Confirming : Mode.Asking}
      canUndo={at > 0}
      {...{ onOpen: noop, onClose: noop }}
      onDecide={decide}
      onUndo={() => setAt(Math.max(0, at - 1))}
      onConfirm={() => (count('sent'), next())}
      onNotNow={() => setAsking(false)}
    />
  );
}

export default function Looks() {
  const { look = Look.Poster, scene = 'overlay' } = useLocalSearchParams<{ look: Look; scene: string }>();
  if (scene === 'play') {
    return (
      <SafeAreaProvider initialMetrics={INSETS}>
        <View style={{ width: 390, height: 844, backgroundColor: '#080808' }}>
          <Play look={look} />
        </View>
      </SafeAreaProvider>
    );
  }

  const page = pageCard(scene === 'loading' ? Shots.Loading : scene === 'failed' ? Shots.Failed : Shots.Ready);
  const handlers = { onDecide: noop, onOpen: noop, onClose: noop, onUndo: noop, onConfirm: noop, onNotNow: noop };
  const deck = (cards: typeof workCard[], at: number, extra: object = {}) => <DeckView look={look} cards={cards} at={at} total={4} measuredMs={MEASURED_MS} {...handlers} {...extra} />;

  const SCENES: Record<string, () => React.ReactNode> = {
    overlay: () => deck([problemCard, outsideCard, workCard, page], 0, { behind: <Chats /> }),
    page: () => deck([page, problemCard], 1, { canUndo: true }),
    loading: () => deck([page, problemCard], 1, { canUndo: true }),
    failed: () => deck([page, problemCard], 1, { canUndo: true }),
    outside: () => deck([outsideCard, workCard], 1, { canUndo: true }),
    problem: () => deck([problemCard, outsideCard], 0),
    yes: () => deck([page, problemCard], 1, { startX: HALF_SWIPE_PX, canUndo: true }),
    no: () => deck([problemCard, outsideCard], 0, { startX: -HALF_SWIPE_PX }),
    confirm: () => deck([outsideCard, workCard], 1, { mode: Mode.Confirming, canUndo: true }),
    work: () => deck([workCard, page], 2),
    details: () => <CardDetails card={page} rows={DETAIL_ROWS} caption="Lines changed" onClose={noop} />,
    end: () => <DeckEnd tally={TALLY} tookLabel={TOOK} frozenAt={0.42} onDone={noop} width={390} height={844} />
  };

  return (
    <SafeAreaProvider initialMetrics={INSETS}>
      <View style={{ width: 390, height: 844, backgroundColor: '#080808' }}>{SCENES[scene]()}</View>
    </SafeAreaProvider>
  );
}
