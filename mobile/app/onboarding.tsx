import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { single } from '../../packages/swipe-model/src';
import { useApp } from '../src/app-state';
import { cardOf } from '../src/swipes/cards';
import { space } from '../src/theme';
import { FixtureTransport } from '../src/transport/fixture';
import { CardKind, type Proposal } from '../src/transport/types';
import { Button } from '../src/ui/Button';
import { Stage } from '../src/ui/Stage';
import { SwipeCard } from '../src/ui/SwipeCard';

const demo = new FixtureTransport();

const sample = (all: Proposal[]): Proposal | undefined => {
  const noted = all.find((candidate) => candidate.note);

  return noted && { ...noted, kind: CardKind.Proposal };
};

export default function Onboarding() {
  const { finishOnboarding } = useApp();
  const router = useRouter();
  const [proposal, setProposal] = useState<Proposal>();
  const finish = () => void finishOnboarding().then(() => router.replace('/'));

  useEffect(() => {
    demo.proposals().then((all) => setProposal(sample(all)));
  }, []);

  return (
    <Stage
      title={'swipe what\nyour agents made'}
      note="Right brings it into your code. Left lets it go."
      art={<View style={styles.card}>{proposal ? <SwipeCard card={single(cardOf(proposal))} proposal={proposal} onDecide={finish} /> : null}</View>}
    >
      <Button label="Get started" onPress={finish} />
    </Stage>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, paddingTop: space.s2 }
});
