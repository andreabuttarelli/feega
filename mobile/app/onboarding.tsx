import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { FixtureTransport } from '../src/transport/fixture';
import { single } from '../../packages/swipe-model/src';
import { cardOf } from '../src/swipes/cards';
import { ItemKind, type Item, type Proposal } from '../src/transport/types';
import { color, radius, space, type } from '../src/theme';
import { Wordmark } from '../src/ui/Brand';
import { Column } from '../src/layout';
import { Centered } from '../src/ui/Centered';
import { Lead } from '../src/ui/kit/Header';
import { Body, Screen } from '../src/ui/kit/Screen';
import { Button, ButtonLook } from '../src/ui/Button';
import { PixelCover } from '../src/ui/PixelCover';
import { ItemRow } from '../src/ui/rows/registry';
import { SwipeCard } from '../src/ui/SwipeCard';

enum Visual {
  Chat = 'chat',
  Swipe = 'swipe',
  Connect = 'connect'
}

const STEPS = [
  { visual: Visual.Chat, seed: 11, title: 'your agents, in your pocket', body: 'Chat with the agents working on your project. Tap a preview to open the page.' },
  { visual: Visual.Swipe, seed: 23, title: 'swipe what they made', body: 'Right applies it, left discards it, up asks again.' },
  { visual: Visual.Connect, seed: 37, title: 'connect your computer', body: 'Scan a code on your wi-fi, pick a computer you signed in on, or use Feega Cloud.' }
];

const demo = new FixtureTransport();

const COMPUTERS = [
  { name: 'Studio Mac', state: 'Online' },
  { name: 'Feega Cloud', state: 'Online' }
];

function Chat({ items }: { items: Item[] }) {
  const shown = items.filter((item) => item.kind !== ItemKind.Preview && item.kind !== ItemKind.Proposal).slice(0, 4);

  return (
    <View style={styles.sheet}>
      {shown.map((item, index) => (
        <ItemRow key={index} item={item} rowKey={String(index)} />
      ))}
    </View>
  );
}

function Swipe({ proposal }: { proposal: Proposal | undefined }) {
  return <View style={styles.deck}>{proposal ? <SwipeCard card={single(cardOf(proposal))} proposal={proposal} onDecide={() => undefined} /> : null}</View>;
}

function Connect() {
  return (
    <View style={styles.sheet}>
      {COMPUTERS.map((computer) => (
        <View key={computer.name} style={styles.computer}>
          <Text style={styles.computerName}>{computer.name}</Text>
          <Text style={styles.computerState}>{computer.state}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Onboarding() {
  const { finishOnboarding } = useApp();
  const router = useRouter();
  const finish = () => void finishOnboarding().then(() => router.replace('/'));
  const [step, setStep] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [proposal, setProposal] = useState<Proposal>();
  const last = step === STEPS.length - 1;
  const current = STEPS[step];

  useEffect(() => {
    demo.history('pricing').then(setItems);
    demo.proposals().then((all) => setProposal(all.find((candidate) => candidate.note)));
  }, []);

  const footer = (
    <>
      <Button label={last ? 'Sign in' : 'Next'} look={ButtonLook.Primary} onPress={() => (last ? finish() : setStep(step + 1))} />
      <Button label="Skip" look={ButtonLook.Plain} onPress={finish} />
    </>
  );

  return (
    <Screen center={<Wordmark />} lead={Lead.None} body={Body.Fixed}>
      <Centered width={Column.Form} style={styles.screen}>
        <PixelCover seed={current.seed} alive center>
          {current.visual === Visual.Chat ? <Chat items={items} /> : null}
          {current.visual === Visual.Swipe ? <Swipe proposal={proposal} /> : null}
          {current.visual === Visual.Connect ? <Connect /> : null}
        </PixelCover>
        <View style={styles.copy}>
          <View style={styles.dots}>
            {STEPS.map((_, index) => (
              <View key={index} style={[styles.dot, index === step && styles.dotOn]} />
            ))}
          </View>
          <Text style={type.large}>{current.title}</Text>
          <Text style={styles.body}>{current.body}</Text>
        </View>
        <View style={styles.actions}>{footer}</View>
      </Centered>
    </Screen>
  );
}

const DOT_W = 22;
const DOT_H = 4;

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space.gutter, paddingBottom: space.s8, gap: space.gutter },
  sheet: { alignSelf: 'stretch', marginHorizontal: space.s4, padding: space.s3, gap: space.s2, backgroundColor: color.panel, borderRadius: radius.lg, overflow: 'hidden' },
  deck: { flex: 1, margin: space.s4, overflow: 'hidden', justifyContent: 'flex-start' },
  computer: { flexDirection: 'row', justifyContent: 'space-between', padding: space.s3, borderRadius: radius.lg, backgroundColor: color.card },
  computerName: type.body,
  computerState: { ...type.label, color: color.text2 },
  copy: { gap: space.s2 },
  dots: { flexDirection: 'row', gap: space.s2, marginBottom: space.s2 },
  dot: { width: DOT_W, height: DOT_H, borderRadius: radius.sm, backgroundColor: color.divider },
  dotOn: { backgroundColor: color.primary },
  body: { ...type.body, color: color.text2 },
  actions: { gap: space.s2 }
});
