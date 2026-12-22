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
import { OwnComputerSheet } from '../src/ui/OwnComputerSheet';
import { PurchaseDone } from '../src/ui/PurchaseDone';
import { Timeline } from '../src/ui/Timeline';
import { Lead } from '../src/ui/kit/Header';
import { Screen } from '../src/ui/kit/Screen';
import { QuietLinks, type QuietLink } from '../src/ui/QuietLinks';

const WHOM = ['just me', 'every day', 'a team'];

const NOTES: Partial<Record<PaywallView, string>> = {
  [PaywallView.ManagedOnWeb]: 'Your team’s credit plan is managed on the web.',
  [PaywallView.ManagedInStore]: 'Your team has Feega Cloud.',
  [PaywallView.OwnerOnly]: 'Only the team owner can buy a credit plan. Ask them.',
  [PaywallView.Hidden]: 'Feega Cloud isn’t available right now.',
  [PaywallView.NotOpen]: 'Feega Cloud isn’t open yet.',
  [PaywallView.Unreachable]: 'Can’t reach Feega.'
};

const CHECK = 18;
const BILLED_SIZE = 28;
const BILLED_LINE = 34;
const SKELETONS = [0, 1, 2];
const SKELETON_HEIGHT = 84;
const LEAD_PULL = space.s4;
const TALL_SCREEN = 800;
const PLAN_NAME_SIZE = 17;
const PLAN_NAME_LINE = 22;
const PLAN_BODY_SIZE = 14;
const TRY_AGAIN = 'Try again';

const open = (url: string) => () => void Linking.openURL(url);

const dateOf = (day: Date) => day.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });

const plural = (count: number) => (count === 1 ? 'hour' : 'hours');

function Plans({ selected, onChoose }: { selected: PurchasesPackage | null; onChoose: (id: string) => void }) {
  const { packages, plan } = useBilling();
  const costs = plan?.costs;

  return (
    <View accessibilityRole="radiogroup" style={styles.plans}>
      {packages.map((item, index) => {
        const on = item.identifier === selected?.identifier;
        const credits = costs?.planCredits[item.product.identifier];
        const hours = costs && credits ? hoursOf(credits, costs) : null;
        const small = [WHOM[index], credits ? `${credits.toLocaleString()} credits` : null].filter(Boolean).join(' · ');

        return (
          <Pressable key={item.identifier} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${item.product.title}, ${priceOf(item.product)}`} onPress={() => onChoose(item.identifier)} style={[styles.plan, on && styles.planOn]}>
            <View style={styles.head}>
              <Text style={styles.planName}>{item.product.title}</Text>
              <Text style={styles.price}>{item.product.priceString}<Text style={styles.perMonth}> a month</Text></Text>
              <View style={styles.checkRoom}>{on ? <Check size={CHECK} color={color.bright} /> : null}</View>
            </View>
            {hours ? <Text style={styles.worth}>Up to {hours} {plural(hours)} of machine, or AI</Text> : null}
            <Text style={styles.credits}>{small}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Paywall() {
  const { view, plan, busy, note, buy, restore, retry } = useBilling();
  const [own, setOwn] = useState(false);
  const cloud = useCloud();
  const [chosen, setChosen] = useState<string | null>(null);
  const [bought, setBought] = useState(false);
  const { selected, offer } = useOffer(chosen);
  const { height } = useWindowDimensions();
  const tall = height >= TALL_SCREEN;
  const was = useRef(view);
  const blocked = view === PaywallView.NotOpen || view === PaywallView.Unreachable;
  const selling = view === PaywallView.Sell || view === PaywallView.SignInToBuy || blocked;
  const failed = blocked || view === PaywallView.Hidden;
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
          {tall ? <Plans selected={selected} onChoose={setChosen} /> : null}
          <View style={[styles.billing, tall && styles.billingRoomy]}>
            <Text style={styles.billed}>{offer.price}</Text>
            {offer.trial ? <Text style={styles.free}>after {offer.trial} free</Text> : null}
          </View>
          <Button label={busy ? 'One moment' : note ? TRY_AGAIN : offer.button} disabled={busy || blocked} onPress={() => signedIn(() => selected && void buy(selected))} />
          <Text style={styles.terms}>{then}</Text>
        </>
      ) : null}
      {failed ? (
        <>
          <Button label={TRY_AGAIN} look={ButtonLook.Secondary} onPress={retry} />
          <Button label="Use your own computer" look={ButtonLook.Secondary} onPress={() => setOwn(true)} />
        </>
      ) : null}
      {own ? <OwnComputerSheet onClose={() => setOwn(false)} /> : null}
      {cloud.step === CloudStep.Open ? <Button label="Open Feega Cloud" disabled={cloud.busy} onPress={cloud.go} /> : null}
      {view === PaywallView.ManagedInStore ? <Button label={STOREFRONT.manage} look={ButtonLook.Secondary} onPress={open(STOREFRONT.subscriptions)} /> : null}
      <QuietLinks links={links} />
    </>
  );

  return (
    <Screen title="your agents, always on" lead={Lead.Back} onBack={leave} footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        {tall ? <Text style={styles.lead}>They work in the cloud with your computer off.</Text> : null}
        {NOTES[view] ? <Text style={styles.note}>{NOTES[view]}</Text> : null}
        {view === PaywallView.Loading ? <View style={styles.plans}>{SKELETONS.map((row) => <View key={row} style={styles.skeleton} />)}</View> : null}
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
            {tall ? null : <Plans selected={selected} onChoose={setChosen} />}
          </>
        ) : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s6 },
  lead: { ...type.body, color: color.text2, marginTop: -LEAD_PULL },
  note: { ...type.body, color: color.text2 },
  plans: { gap: space.s2 },
  skeleton: { height: SKELETON_HEIGHT, borderRadius: radius.lg, backgroundColor: color.card },
  plan: { gap: space.s1, padding: space.s4, borderRadius: radius.lg, borderWidth: 1, borderColor: color.lineStrong },
  planOn: { backgroundColor: color.tile, borderColor: color.bright },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: space.s2 },
  planName: { ...type.body, fontFamily: face.strong, fontSize: PLAN_NAME_SIZE, lineHeight: PLAN_NAME_LINE, color: color.bright, flex: 1 },
  price: { ...type.body, fontFamily: face.strong, fontSize: PLAN_NAME_SIZE, lineHeight: PLAN_NAME_LINE, color: color.bright },
  perMonth: { ...type.small, fontFamily: face.body, color: color.text3 },
  worth: { ...type.body, fontSize: PLAN_BODY_SIZE, color: color.text },
  credits: { ...type.small, color: color.text3 },
  checkRoom: { width: CHECK, alignSelf: 'center' },
  billing: { alignItems: 'center', marginTop: space.s3 },
  billingRoomy: { marginTop: space.s6 },
  billed: { ...type.title, fontSize: BILLED_SIZE, lineHeight: BILLED_LINE, color: color.bright },
  free: { ...type.small, color: color.text2 },
  terms: { ...type.body, color: color.text, textAlign: 'center' },
  problem: { ...type.body, color: color.statusInk, textAlign: 'center' }
});
