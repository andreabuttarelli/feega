import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../src/app-state';
import { FixtureTransport } from '../src/transport/fixture';
import { ItemKind, Verdict, type Item, type Proposal } from '../src/transport/types';
import { brand, face, space } from '../src/theme';
import { Wordmark } from '../src/ui/Brand';
import { Column } from '../src/layout';
import { inColumn } from '../src/ui/Centered';
import { Button, ButtonLook } from '../src/ui/Button';
import { PixelCover } from '../src/ui/PixelCover';
import { Row } from '../src/ui/Row';
import { SwipeCard } from '../src/ui/SwipeCard';

enum Visual {
  Chat = 'chat',
  Swipe = 'swipe',
  Connect = 'connect'
}

const STEPS = [
  { visual: Visual.Chat, seed: 11, title: 'your agents, in your pocket', body: 'chat with the agents working on your project. tap a preview to open the page.' },
  { visual: Visual.Swipe, seed: 23, title: 'swipe what they made', body: 'right applies it, left discards it, up asks again.' },
  { visual: Visual.Connect, seed: 37, title: 'connect your computer', body: 'scan a code on your wi-fi, pick a computer you signed in on, or use feega cloud.' }
];

const COVER_HEIGHT = 340;
const demo = new FixtureTransport();

const COMPUTERS = [
  { name: 'studio mac', state: 'online' },
  { name: 'feega cloud', state: 'online' }
];

function Chat({ items }: { items: Item[] }) {
  const shown = items.filter((item) => item.kind !== ItemKind.Preview && item.kind !== ItemKind.Proposal).slice(0, 4);

  return (
    <View style={styles.sheet}>
      {shown.map((item, index) => (
        <Row key={index} item={item} />
      ))}
    </View>
  );
}

function Swipe({ proposal }: { proposal: Proposal | undefined }) {
  return <View style={styles.deck}>{proposal ? <SwipeCard proposal={proposal} onDecide={(_verdict: Verdict) => undefined} /> : null}</View>;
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

function Onboarding() {
  const { finishOnboarding } = useApp();
  const [step, setStep] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [proposal, setProposal] = useState<Proposal>();
  const last = step === STEPS.length - 1;
  const current = STEPS[step];

  useEffect(() => {
    demo.history('pricing').then(setItems);
    demo.proposals().then((all) => setProposal(all.find((candidate) => candidate.note)));
  }, []);

  return (
    <View style={styles.screen}>
      <Wordmark />
      <PixelCover seed={current.seed} height={COVER_HEIGHT}>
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
        <Text style={[styles.title, step === 0 && styles.serif]}>{current.title}</Text>
        <Text style={styles.body}>{current.body}</Text>
      </View>
      <View style={styles.actions}>
        <Button label={last ? 'sign in' : 'next'} look={ButtonLook.Orange} onPress={() => (last ? void finishOnboarding() : setStep(step + 1))} />
        <Button label="skip" look={ButtonLook.Outline} onPress={() => void finishOnboarding()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.bg, paddingHorizontal: space.s5, paddingTop: 64, paddingBottom: 36, gap: space.s5, justifyContent: 'space-between' },
  sheet: { flex: 1, margin: space.s4, padding: space.s3, gap: space.s2, backgroundColor: 'rgba(0,0,0,0.78)', borderRadius: 18, overflow: 'hidden' },
  deck: { flex: 1, margin: space.s4, overflow: 'hidden', justifyContent: 'flex-start' },
  computer: { flexDirection: 'row', justifyContent: 'space-between', padding: space.s3, borderRadius: 12, backgroundColor: '#1a1a1a' },
  computerName: { color: brand.ink, fontFamily: face.strong, fontSize: 17 },
  computerState: { color: brand.accentSoft, fontFamily: face.body, fontSize: 15 },
  copy: { gap: space.s2 },
  dots: { flexDirection: 'row', gap: 6, marginBottom: space.s2 },
  dot: { width: 22, height: 4, borderRadius: 2, backgroundColor: brand.line },
  dotOn: { backgroundColor: brand.accent },
  title: { color: brand.ink, fontFamily: face.strong, fontSize: 38, lineHeight: 40, letterSpacing: -1.6 },
  serif: { fontFamily: face.serif, fontSize: 46, lineHeight: 46, letterSpacing: -1.8 },
  body: { color: brand.ink2, fontFamily: face.body, fontSize: 18, lineHeight: 27, letterSpacing: -0.2 },
  actions: { gap: space.s2 }
});

export default inColumn(Onboarding, Column.Form);
