import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { Column } from '../src/layout';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { costLine } from '../src/purchases/credit-plan';
import { priceOf } from '../src/purchases/offer';
import { PaywallView } from '../src/purchases/paywall';
import { STOREFRONT } from '../src/purchases/storefront';
import { useOffer } from '../src/purchases/use-offer';
import { CloudStep } from '../src/start/cloud-step';
import { useCloud } from '../src/start/use-cloud';
import { color, face, radius, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { Screen } from '../src/ui/kit/Screen';
import { QuietLinks, type QuietLink } from '../src/ui/QuietLinks';

const PERKS = ['Your agents keep working with your computer off', 'Nothing to install', 'One credit balance for AI and machines, shared with your team'];

const PLANS: Record<string, { name: string; credits: string }> = {
  small: { name: 'Small', credits: '1,300 credits each month' },
  medium: { name: 'Medium', credits: '3,250 credits each month' },
  large: { name: 'Large', credits: '6,500 credits each month' }
};

const NOTES: Partial<Record<PaywallView, string>> = {
  [PaywallView.Loading]: 'Checking your plan…',
  [PaywallView.ManagedOnWeb]: 'Your team’s credit plan is managed on the web.',
  [PaywallView.ManagedInStore]: 'Your team has Feega Cloud.',
  [PaywallView.OwnerOnly]: 'Only the team owner can buy a credit plan. Ask them.',
  [PaywallView.Hidden]: 'Feega Cloud is not on sale here yet. Your own computer stays free, with chats, swipes and your own agents.'
};

const CHECK = 18;

const labelOf = (item: PurchasesPackage) => PLANS[item.identifier] ?? { name: item.product.title, credits: '' };

const open = (url: string) => () => void Linking.openURL(url);

function Plans({ selected, onChoose }: { selected: PurchasesPackage | null; onChoose: (id: string) => void }) {
  const { packages } = useBilling();

  return (
    <View accessibilityRole="radiogroup">
      {packages.map((item) => {
        const { name, credits } = labelOf(item);
        const on = item.identifier === selected?.identifier;

        return (
          <Pressable key={item.identifier} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${name}, ${priceOf(item.product)}`} onPress={() => onChoose(item.identifier)} style={[styles.plan, on && styles.planOn]}>
            <View style={styles.planText}>
              <Text style={styles.planName}>{name}</Text>
              <Text style={styles.credits}>{credits}</Text>
            </View>
            <Text style={type.body}>{item.product.priceString}</Text>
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
  const { selected, offer } = useOffer(chosen);
  const selling = view === PaywallView.Sell || view === PaywallView.SignInToBuy;

  const signedIn = (action: () => void) => (view === PaywallView.SignInToBuy ? router.push('/login') : action());

  const links: QuietLink[] = [
    ...(selling || view === PaywallView.ManagedInStore ? [{ label: 'Restore', onPress: () => signedIn(() => void restore()) }] : []),
    { label: 'Terms', onPress: open(LEGAL.terms) },
    { label: 'Privacy', onPress: open(LEGAL.privacy) }
  ];

  const footer = (
    <>
      {note || cloud.note ? <Text style={styles.problem} accessibilityRole="alert">{note || cloud.note}</Text> : null}
      {selling && offer ? (
        <>
          <Button label={busy ? 'One moment' : offer.button} disabled={busy} onPress={() => signedIn(() => selected && void buy(selected))} />
          <Text style={styles.terms}>{offer.terms}</Text>
        </>
      ) : null}
      {cloud.step === CloudStep.Open ? <Button label="Open Feega Cloud" disabled={cloud.busy} onPress={cloud.go} /> : null}
      {view === PaywallView.ManagedInStore ? <Button label={STOREFRONT.manage} look={ButtonLook.Secondary} onPress={open(STOREFRONT.subscriptions)} /> : null}
      <QuietLinks links={links} />
    </>
  );

  return (
    <Screen title="feega cloud" footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        {NOTES[view] ? <Text style={styles.note}>{NOTES[view]}</Text> : null}
        {selling ? (
          <>
            <View style={styles.perks}>
              {PERKS.map((perk) => (
                <View key={perk} style={styles.perk}>
                  <Check size={CHECK} color={color.primary} />
                  <Text style={styles.perkText}>{perk}</Text>
                </View>
              ))}
            </View>
            <Plans selected={selected} onChoose={setChosen} />
            <Text style={styles.fine}>
              {plan?.costs ? `${costLine(plan.costs)} ` : ''}
              {STOREFRONT.charge}. Renews until you cancel. Unused credits do not carry over.
            </Text>
          </>
        ) : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s6 },
  note: { ...type.body, color: color.text2 },
  perks: { gap: space.s3 },
  perk: { flexDirection: 'row', gap: space.s3 },
  perkText: { ...type.body, flex: 1 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: space.s3, marginHorizontal: -space.s3, padding: space.s3, borderRadius: radius.lg },
  planOn: { backgroundColor: color.tile },
  planText: { flex: 1 },
  planName: { ...type.body, fontFamily: face.strong },
  credits: { ...type.label, fontFamily: face.body, color: color.text2 },
  terms: { ...type.body, color: color.text, textAlign: 'center' },
  problem: { ...type.body, color: color.statusInk },
  fine: { ...type.small, color: color.text3 }
});
