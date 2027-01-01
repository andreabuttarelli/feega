import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Column } from '../src/layout';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { hoursOf } from '../src/purchases/credit-plan';
import { PaywallView } from '../src/purchases/paywall';
import { noteOf } from '../src/purchases/paywall-note';
import { KNOWN_CREDITS, PLAN_NAMES, CLOUD_LINE, DEVICE_LINE, billedOf, trialLine } from '../src/purchases/plan-copy';
import { useOffer } from '../src/purchases/use-offer';
import { FEEGO, type SpeakerLook } from '../src/state/speaker';
import { CloudStep } from '../src/start/cloud-step';
import { useCloud } from '../src/start/use-cloud';
import { color, face, radius, space, type } from '../src/theme';
import { Button, ButtonSize } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { AgentFace } from '../src/ui/AgentFace';
import { Mark } from '../src/ui/Mark';
import { WayCard } from '../src/ui/WayCard';
import { CloudWay } from '../src/ui/pair/PairScreen';
import { Lead } from '../src/ui/kit/Header';
import { Screen } from '../src/ui/kit/Screen';
import { FinePrint } from '../src/ui/FinePrint';
import { QuietLinks, type QuietLink } from '../src/ui/QuietLinks';

const FAILED: ReadonlySet<PaywallView> = new Set([PaywallView.Hidden, PaywallView.NotOpen, PaywallView.Unreachable]);
const BUYABLE: ReadonlySet<PaywallView> = new Set([PaywallView.Sell, PaywallView.SignInToBuy]);

const MARK_SIZE = 28;
const CREW: { look: SpeakerLook; size: number }[] = [
  { look: { shape: 'dome', color: '#ff5100', face: 'happy', seed: 3 }, size: 48 },
  { look: FEEGO.look, size: 72 },
  { look: { shape: 'triangle', color: '#0f9d58', face: 'smile', seed: 7 }, size: 48 }
];
const SEGMENT_RADIUS = 14;
const PRICE_SIZE = 28;
const SKELETON_HEIGHT = 120;

const open = (url: string) => () => void Linking.openURL(url);

const plural = (count: number) => (count === 1 ? 'hour' : 'hours');

enum Way {
  Cloud = 'cloud',
  Device = 'device'
}

export default function Paywall() {
  const [way, setWay] = useState(Way.Cloud);
  const { view, plan, busy, note, packages, buy, restore, retry } = useBilling();
  const cloud = useCloud();
  const [chosen, setChosen] = useState<string | null>(null);
  const { selected, offer } = useOffer(chosen);
  const was = useRef(view);
  const costs = plan?.costs;

  useEffect(() => {
    if (was.current === PaywallView.Sell && view === PaywallView.ManagedInStore) {
      router.replace('/');
    }

    was.current = view;
  }, [view]);

  const index = Math.max(0, packages.findIndex((item) => item.identifier === selected?.identifier));
  const creditsOf = (at: number) => (packages[at] ? costs?.planCredits[packages[at].product.identifier] ?? KNOWN_CREDITS[packages[at].product.identifier] ?? null : null);
  const credits = creditsOf(index);
  const hours = costs && credits ? hoursOf(credits, costs) : null;
  const trialHours = offer?.trial && costs ? hoursOf(costs.trialCredits, costs) : null;
  const billed = billedOf(selected?.product.subscriptionPeriod ?? null);
  const line = noteOf(view, note);
  const failed = FAILED.has(view) || Boolean(note);

  const leave = () => (router.canGoBack() ? false : (router.replace('/'), true));

  const press = () => {
    if (cloud.step === CloudStep.Open && !BUYABLE.has(view)) {
      cloud.go();
      return;
    }

    if (!BUYABLE.has(view) || !selected) {
      retry();
      return;
    }

    view === PaywallView.SignInToBuy ? router.push('/login') : void buy(selected);
  };

  const links: QuietLink[] = [
    { label: 'Restore', onPress: () => void restore() },
    { label: 'Terms of Use', onPress: open(LEGAL.eula) },
    { label: 'Privacy', onPress: open(LEGAL.privacy) }
  ];

  const footer = (
    <>
      {way === Way.Cloud && offer && billed ? <Text style={styles.renews}>{offer.trial ? `Free for ${offer.trial}, then ${offer.price}. ` : ''}Renews {billed}, cancel any time</Text> : null}
      {way === Way.Device ? (
        <Button size={ButtonSize.Large} label="Pair your device" onPress={() => router.push({ pathname: '/connect', params: { cloud: CloudWay.Hidden } })} />
      ) : (
        <Button size={ButtonSize.Large} label={busy ? 'One moment' : cloud.step === CloudStep.Open && !BUYABLE.has(view) ? 'Open Feega Cloud' : offer?.button ?? 'Subscribe'} onPress={press} />
      )}
      {way === Way.Cloud && line ? <Text style={styles.problem} accessibilityRole="alert">{line}</Text> : null}
      {way === Way.Cloud && failed ? <QuietLinks links={[{ label: 'Try again', onPress: retry }]} /> : null}
      <FinePrint links={links} />
    </>
  );

  return (
    <Screen lead={Lead.Back} onBack={leave} overlay={<Mark size={MARK_SIZE} />} footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        <View style={styles.crew}>
          {CREW.map(({ look, size }) => (
            <AgentFace key={look.shape} look={look} size={size} />
          ))}
        </View>
        <Text style={styles.title}>put your agents to work</Text>
        <WayCard title="Feega Cloud" chosen={way === Way.Cloud} onPress={() => setWay(Way.Cloud)}>
          {packages.length ? (
            <>
              {offer ? (
                <Text style={styles.price}>
                  {selected?.product.priceString}
                  <Text style={styles.per}> {billed}</Text>
                </Text>
              ) : null}
              <Text style={styles.line}>{CLOUD_LINE}</Text>
              <View accessibilityRole="radiogroup" style={styles.segments}>
                {packages.map((item, at) => {
                  const on = item.identifier === selected?.identifier;

                  return (
                    <Pressable key={item.identifier} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => (setWay(Way.Cloud), setChosen(item.identifier))} style={[styles.segment, on && styles.segmentOn]}>
                      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{PLAN_NAMES[at] ?? item.product.title}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {credits ? <Text style={styles.line}>{credits.toLocaleString()} credits a month{hours ? `, about ${hours} ${plural(hours)}` : ''}</Text> : null}
              {trialHours ? <Text style={styles.line}>{trialLine(trialHours)}</Text> : null}
            </>
          ) : (
            <View style={styles.skeleton} />
          )}
        </WayCard>
        {cloud.step === CloudStep.Checkout ? (
          <WayCard title="Your own device" chosen={way === Way.Device} onPress={() => setWay(Way.Device)}>
            <Text style={styles.price}>Free</Text>
            <Text style={styles.line}>{DEVICE_LINE}</Text>
          </WayCard>
        ) : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: space.s4 },
  crew: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: space.s1 },
  title: { ...type.large, textAlign: 'center' },
  line: { ...type.body, color: color.text2 },
  segments: { flexDirection: 'row', padding: space.s1, borderRadius: SEGMENT_RADIUS, backgroundColor: color.panel },
  segment: { flex: 1, alignItems: 'center', paddingVertical: space.s3, borderRadius: SEGMENT_RADIUS - space.s1 },
  segmentOn: { backgroundColor: color.lineStrong },
  segmentText: { ...type.body, fontFamily: face.strong, color: color.text3 },
  segmentTextOn: { color: color.bright },
  skeleton: { height: SKELETON_HEIGHT, borderRadius: radius.lg, backgroundColor: color.tile },
  price: { ...type.title, fontSize: PRICE_SIZE, lineHeight: PRICE_SIZE + space.s1 },
  per: { ...type.body, color: color.text2 },
  renews: { ...type.small, color: color.text2, textAlign: 'center' },
  problem: { ...type.body, color: color.errorInk, textAlign: 'center' }
});
