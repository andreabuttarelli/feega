import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { Column } from '../src/layout';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { hoursOf } from '../src/purchases/credit-plan';
import { priceOf } from '../src/purchases/offer';
import { PaywallView } from '../src/purchases/paywall';
import { STOREFRONT } from '../src/purchases/storefront';
import { useOffer } from '../src/purchases/use-offer';
import { CloudStep } from '../src/start/cloud-step';
import { useCloud } from '../src/start/use-cloud';
import { color, face, radius, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { PurchaseDone } from '../src/ui/PurchaseDone';
import { Timeline } from '../src/ui/Timeline';
import { Lead } from '../src/ui/kit/Header';
import { Screen } from '../src/ui/kit/Screen';
import { QuietLinks, type QuietLink } from '../src/ui/QuietLinks';

const WHOM = ['just me', 'every day', 'a team'];

const NOTES: Partial<Record<PaywallView, string>> = {
  [PaywallView.Loading]: 'Checking your plan…',
  [PaywallView.ManagedOnWeb]: 'Your team’s credit plan is managed on the web.',
  [PaywallView.ManagedInStore]: 'Your team has Feega Cloud.',
  [PaywallView.OwnerOnly]: 'Only the team owner can buy a credit plan. Ask them.',
  [PaywallView.Hidden]: 'Feega Cloud is not on sale here yet. Your own computer stays free, with chats, swipes and your own agents.'
};

const CHECK = 18;
const BILLED_SIZE = 28;
const BILLED_LINE = 34;
const TALL_SCREEN = 800;
const PRICE_WIDTH = 64;
const TRY_AGAIN = 'Try again';

const open = (url: string) => () => void Linking.openURL(url);

const dateOf = (day: Date) => day.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

const plural = (count: number) => (count === 1 ? 'hour' : 'hours');

function Plans({ selected, onChoose, compact }: { selected: PurchasesPackage | null; onChoose: (id: string) => void; compact: boolean }) {
  const { packages, plan } = useBilling();
  const costs = plan?.costs;

  return (
    <View accessibilityRole="radiogroup" style={styles.plans}>
      {packages.map((item, index) => {
        const on = item.identifier === selected?.identifier;
        const credits = costs?.planCredits[item.product.identifier];
        const hours = costs && credits ? hoursOf(credits, costs) : null;

        return (
          <Pressable key={item.identifier} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${item.product.title}, ${priceOf(item.product)}`} onPress={() => onChoose(item.identifier)} style={[styles.plan, on && styles.planOn]}>
            <View style={styles.planText}>
              <Text style={styles.planName}>{item.product.title}<Text style={styles.whom}>  {WHOM[index]}</Text></Text>
              {hours ? <Text style={styles.worth}>up to {hours} {plural(hours)} of machine, or AI</Text> : null}
              {credits && !compact ? <Text style={styles.credits}>{credits.toLocaleString()} credits</Text> : null}
            </View>
            <Text style={styles.price}>{item.product.priceString}</Text>
            {on ? <Check size={CHECK} color={color.bright} /> : <View style={styles.checkRoom} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Paywall() {
  const { view, plan, busy, note, buy, restore } = useBilling();
  const cloud = useCloud();
  const [chosen, setChosen] = useState<string | null>(null);
  const [bought, setBought] = useState(false);
  const { selected, offer } = useOffer(chosen);
  const { height } = useWindowDimensions();
  const tall = height >= TALL_SCREEN;
  const was = useRef(view);
  const selling = view === PaywallView.Sell || view === PaywallView.SignInToBuy;
  const costs = plan?.costs;

  useEffect(() => {
    if (was.current === PaywallView.Sell && view === PaywallView.ManagedInStore) {
      setBought(true);
    }

    was.current = view;
  }, [view]);

  const selectedCredits = selected ? costs?.planCredits[selected.product.identifier] : undefined;
  const selectedHours = costs && selectedCredits ? hoursOf(selectedCredits, costs) : null;

  if (bought) {
    return <PurchaseDone />;
  }

  const leave = () => (router.canGoBack() ? false : (router.replace('/'), true));

  const signedIn = (action: () => void) => (view === PaywallView.SignInToBuy ? router.push('/login') : action());

  const links: QuietLink[] = [
    ...(selling || view === PaywallView.ManagedInStore ? [{ label: 'Restore', onPress: () => signedIn(() => void restore()) }] : []),
    { label: 'Terms of Use (EULA)', onPress: open(LEGAL.eula) },
    { label: 'Privacy', onPress: open(LEGAL.privacy) }
  ];

  const trialHours = costs ? hoursOf(costs.trialCredits, costs) : null;
  const then = offer ? `Renews monthly until you cancel. Cancel any time in ${STOREFRONT.cancelAt}.` : '';

  const footer = (
    <>
      {note || cloud.note ? <Text style={styles.problem} accessibilityRole="alert">{note || cloud.note}</Text> : null}
      {selling && offer ? (
        <>
          {tall ? <Plans selected={selected} onChoose={setChosen} compact={false} /> : null}
          <View style={styles.billing}>
            <Text style={styles.billed}>{offer.price}</Text>
            {offer.trial ? <Text style={styles.free}>after {offer.trial} free</Text> : null}
          </View>
          <Button label={busy ? 'One moment' : note ? TRY_AGAIN : offer.button} disabled={busy} onPress={() => signedIn(() => selected && void buy(selected))} />
          <Text style={styles.terms}>{then}</Text>
        </>
      ) : null}
      {cloud.step === CloudStep.Open ? <Button label="Open Feega Cloud" disabled={cloud.busy} onPress={cloud.go} /> : null}
      {view === PaywallView.ManagedInStore ? <Button label={STOREFRONT.manage} look={ButtonLook.Secondary} onPress={open(STOREFRONT.subscriptions)} /> : null}
      <QuietLinks links={links} />
    </>
  );

  return (
    <Screen title="your agents, always on" lead={Lead.Back} onBack={leave} footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        <Text style={styles.lead}>They work in the cloud with your computer off.</Text>
        {NOTES[view] ? <Text style={styles.note}>{NOTES[view]}</Text> : null}
        {selling ? (
          <>
            {offer?.trial && offer.trialEnds ? (
              <Timeline
                steps={[
                  { when: 'Today', now: true, what: `free${trialHours ? `, ${trialHours} ${plural(trialHours)} of cloud machine` : ''}, use your own Claude or Codex` },
                  { when: `In ${offer.trial} (${dateOf(offer.trialEnds)})`, what: `${offer.price}${selectedHours ? `, up to ${selectedHours} ${plural(selectedHours)} of machine, or AI` : ''}, unless you cancel` }
                ]}
              />
            ) : null}
            {tall ? null : <Text style={styles.fine}>Medium and Large are below.</Text>}
            {tall ? null : <Plans selected={selected} onChoose={setChosen} compact />}
          </>
        ) : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s6 },
  lead: { ...type.body, color: color.text2 },
  note: { ...type.body, color: color.text2 },
  plans: { gap: space.s2 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingVertical: space.s3, paddingHorizontal: space.s4, borderRadius: radius.lg },
  planOn: { backgroundColor: color.tile },
  planText: { flex: 1 },
  planName: { ...type.body, fontFamily: face.strong, color: color.bright },
  whom: { ...type.label, fontFamily: face.body, color: color.text3 },
  worth: { ...type.body, color: color.text },
  credits: { ...type.small, color: color.text3 },
  price: { ...type.body, color: color.bright, width: PRICE_WIDTH, textAlign: 'right' },
  fine: { ...type.small, color: color.text3 },
  checkRoom: { width: CHECK },
  billing: { alignItems: 'center' },
  billed: { ...type.title, fontSize: BILLED_SIZE, lineHeight: BILLED_LINE, color: color.bright },
  free: { ...type.small, color: color.text2 },
  terms: { ...type.body, color: color.text, textAlign: 'center' },
  problem: { ...type.body, color: color.statusInk, textAlign: 'center' }
});
