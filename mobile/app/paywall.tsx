import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Column } from '../src/layout';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { hoursOf } from '../src/purchases/credit-plan';
import { PaywallView } from '../src/purchases/paywall';
import { noteOf } from '../src/purchases/paywall-note';
import { KNOWN_CREDITS, PLAN_NAMES, billedOf, multipleOf, ticksOf } from '../src/purchases/plan-copy';
import { useOffer } from '../src/purchases/use-offer';
import { CloudStep } from '../src/start/cloud-step';
import { useCloud } from '../src/start/use-cloud';
import { color, face, radius, space, type } from '../src/theme';
import { Button, ButtonSize } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { Mark } from '../src/ui/Mark';
import { PurchaseDone } from '../src/ui/PurchaseDone';
import { Lead } from '../src/ui/kit/Header';
import { Screen } from '../src/ui/kit/Screen';
import { FinePrint } from '../src/ui/FinePrint';
import { QuietLinks, type QuietLink } from '../src/ui/QuietLinks';

const FAILED: ReadonlySet<PaywallView> = new Set([PaywallView.Hidden, PaywallView.NotOpen, PaywallView.Unreachable]);
const BUYABLE: ReadonlySet<PaywallView> = new Set([PaywallView.Sell, PaywallView.SignInToBuy]);

const MARK_SIZE = 28;
const TICK = 18;
const TITLE_SIZE = 26;
const FIGURE_SIZE = 36;
const PANEL_RADIUS = 20;
const SEGMENT_RADIUS = 14;
const PRICE_SIZE = 28;
const SKELETON = [0, 1, 2];

const open = (url: string) => () => void Linking.openURL(url);

const plural = (count: number) => (count === 1 ? 'hour' : 'hours');

export default function Paywall() {
  const { view, plan, busy, note, packages, buy, restore, retry } = useBilling();
  const cloud = useCloud();
  const [chosen, setChosen] = useState<string | null>(null);
  const [bought, setBought] = useState(false);
  const { selected, offer } = useOffer(chosen);
  const was = useRef(view);
  const costs = plan?.costs;

  useEffect(() => {
    if (was.current === PaywallView.Sell && view === PaywallView.ManagedInStore) {
      setBought(true);
    }

    was.current = view;
  }, [view]);

  if (bought) {
    return <PurchaseDone />;
  }

  const index = Math.max(0, packages.findIndex((item) => item.identifier === selected?.identifier));
  const creditsOf = (at: number) => (packages[at] ? costs?.planCredits[packages[at].product.identifier] ?? KNOWN_CREDITS[packages[at].product.identifier] ?? null : null);
  const credits = creditsOf(index);
  const hours = costs && credits ? hoursOf(credits, costs) : null;
  const baseCredits = creditsOf(0);
  const multiple = index > 0 && credits && baseCredits && credits > baseCredits ? multipleOf(credits, baseCredits) : null;
  const trialHours = offer?.trial && costs ? hoursOf(costs.trialCredits, costs) : null;
  const ticks = ticksOf({ index, credits, baseCredits, trialHours });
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
      {offer ? (
        <View style={styles.priceBox}>
          <Text style={styles.price}>{selected?.product.priceString}</Text>
          {billed ? <Text style={styles.billed}>Billed {billed}</Text> : null}
          {offer.trial ? <Text style={styles.trial}>Free for {offer.trial}, then {offer.price}</Text> : null}
        </View>
      ) : null}
      {offer && billed ? <Text style={styles.renews}>Renews {billed}, cancel any time</Text> : null}
      <Button size={ButtonSize.Large} label={busy ? 'One moment' : cloud.step === CloudStep.Open && !BUYABLE.has(view) ? 'Open Feega Cloud' : offer?.button ?? 'Subscribe'} onPress={press} />
      {line ? <Text style={styles.problem} accessibilityRole="alert">{line}</Text> : null}
      {failed ? <QuietLinks links={[{ label: 'Try again', onPress: retry }]} /> : null}
      <FinePrint links={links} />
    </>
  );

  return (
    <Screen lead={Lead.Back} onBack={leave} overlay={<Mark size={MARK_SIZE} />} footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        <Text style={styles.title}>Your agents, always on</Text>
        <View style={styles.panel}>
          {packages.length ? (
            <>
              <View accessibilityRole="radiogroup" style={styles.segments}>
                {packages.map((item, at) => {
                  const on = item.identifier === selected?.identifier;

                  return (
                    <Pressable key={item.identifier} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setChosen(item.identifier)} style={[styles.segment, on && styles.segmentOn]}>
                      <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{PLAN_NAMES[at] ?? item.product.title}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {credits ? (
                <View>
                  <View style={styles.figureRow}>
                    <Text style={styles.figure}>{credits.toLocaleString()} credits</Text>
                    {multiple ? <Text style={styles.pill}>{multiple}</Text> : null}
                  </View>
                  {hours ? <Text style={styles.unit}>about {hours} {plural(hours)} of cloud machine a month, or AI</Text> : null}
                </View>
              ) : null}
              <View style={styles.ticks}>
                {ticks.map((tick) => (
                  <View key={tick} style={styles.tick}>
                    <Check size={TICK} color={color.bright} />
                    <Text style={styles.tickText}>{tick}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            SKELETON.map((row) => <View key={row} style={styles.skeleton} />)
          )}
        </View>
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: space.s6 },
  title: { ...type.body, fontSize: TITLE_SIZE, lineHeight: TITLE_SIZE + space.s2, color: color.bright, textAlign: 'center' },
  panel: { flex: 1, gap: space.s6, padding: space.s4, borderRadius: PANEL_RADIUS, backgroundColor: color.card },
  segments: { flexDirection: 'row', padding: space.s1, borderRadius: SEGMENT_RADIUS, backgroundColor: color.panel },
  segment: { flex: 1, alignItems: 'center', paddingVertical: space.s3, borderRadius: SEGMENT_RADIUS - space.s1 },
  segmentOn: { backgroundColor: color.lineStrong },
  segmentText: { ...type.body, fontFamily: face.strong, color: color.text3 },
  segmentTextOn: { color: color.bright },
  figure: { ...type.large, fontFamily: face.body, fontSize: FIGURE_SIZE, lineHeight: FIGURE_SIZE + space.s2, color: color.bright },
  figureRow: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  pill: { ...type.label, color: color.accent, backgroundColor: color.accentSoft, paddingHorizontal: space.s3, paddingVertical: space.s1, borderRadius: radius.full, overflow: 'hidden' },
  unit: { ...type.body, color: color.bright },
  ticks: { gap: space.s3 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  tickText: { ...type.body, flex: 1, color: color.bright },
  skeleton: { height: 56, borderRadius: radius.lg, backgroundColor: color.tile },
  priceBox: { padding: space.s4, borderRadius: radius.lg, borderWidth: 2, borderColor: color.accent, backgroundColor: color.accentFaint },
  price: { ...type.title, fontFamily: face.strong, fontSize: PRICE_SIZE, lineHeight: PRICE_SIZE + space.s1, color: color.bright },
  billed: { ...type.body, color: color.text2 },
  trial: { ...type.body, color: color.accent },
  renews: { ...type.small, color: color.text2, textAlign: 'center' },
  problem: { ...type.body, color: color.statusInk, textAlign: 'center' }
});
