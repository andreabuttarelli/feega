import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { useApp } from '../src/app-state';
import { LEGAL } from '../src/legal';
import { useBilling } from '../src/purchases/billing';
import { costLine } from '../src/purchases/credit-plan';
import { PaywallView } from '../src/purchases/paywall';
import { color, face, prose, radius, space } from '../src/theme';
import { Column } from '../src/layout';
import { Button, ButtonLook } from '../src/ui/Button';
import { inColumn } from '../src/ui/Centered';

const SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

const CREDITS_OF_PACKAGE: Record<string, { name: string; credits: string }> = {
  small: { name: 'Small', credits: '1,300 credits each month' },
  medium: { name: 'Medium', credits: '3,250 credits each month' },
  large: { name: 'Large', credits: '6,500 credits each month' }
};

const SHARED_NOTE = 'One credit balance pays for AI and for machines. It belongs to your whole team, not just to you.';

const NOTES: Partial<Record<PaywallView, string>> = {
  [PaywallView.Loading]: 'Checking your plan…',
  [PaywallView.ManagedOnWeb]: 'Your team’s credit plan is managed on the web.',
  [PaywallView.ManagedInStore]: 'Your team has a credit plan from the App Store.',
  [PaywallView.SignInToBuy]: 'Sign in to subscribe. Only a team owner can buy a plan.',
  [PaywallView.OwnerOnly]: 'Only the team owner can buy a credit plan. Ask them.',
  [PaywallView.Hidden]: 'Credit plans are not available right now.'
};

const labelOf = (item: PurchasesPackage) => CREDITS_OF_PACKAGE[item.identifier] ?? { name: item.product.title, credits: '' };

function Paywall() {
  const { view, plan, packages, busy, note, buy, restore } = useBilling();
  const { signOut } = useApp();
  const [chosen, setChosen] = useState<string | null>(null);
  const selling = view === PaywallView.Sell || view === PaywallView.SignInToBuy;
  const selected = packages.find((item) => item.identifier === chosen) ?? packages[1] ?? packages[0];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Credits</Text>
      <Text style={styles.note}>{SHARED_NOTE}</Text>
      {NOTES[view] ? <Text style={styles.note}>{NOTES[view]}</Text> : null}
      {view === PaywallView.ManagedInStore ? <Button label="Manage in Apple subscriptions" look={ButtonLook.Quiet} onPress={() => void Linking.openURL(SUBSCRIPTIONS_URL)} /> : null}
      {selling ? (
        <View style={styles.group}>
          {packages.map((item) => {
            const label = labelOf(item);

            return (
              <Pressable key={item.identifier} accessibilityRole="button" accessibilityLabel={`${label.name} ${item.product.priceString}`} onPress={() => setChosen(item.identifier)} style={[styles.plan, item.identifier === selected?.identifier && styles.planOn]}>
                <View>
                  <Text style={styles.planName}>{label.name}</Text>
                  <Text style={styles.perk}>{label.credits}</Text>
                </View>
                <Text style={styles.planPrice}>{item.product.priceString}</Text>
              </Pressable>
            );
          })}
          {view === PaywallView.SignInToBuy ? (
            <Button label="Sign in to subscribe" look={ButtonLook.Primary} onPress={() => void signOut()} />
          ) : (
            <Button label={busy ? 'One moment' : 'Subscribe'} look={ButtonLook.Primary} disabled={busy || !selected} onPress={() => selected && void buy(selected)} />
          )}
          {plan?.costs ? <Text style={styles.fine}>{costLine(plan.costs)}</Text> : null}
          <Text style={styles.fine}>Payment is charged to your Apple account. The plan renews every month until you cancel it in your Apple subscriptions. The balance starts fresh at each renewal: unused credits do not carry over.</Text>
        </View>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {view === PaywallView.Sell || view === PaywallView.ManagedInStore ? <Button label="Restore purchases" look={ButtonLook.Quiet} disabled={busy} onPress={() => void restore()} /> : null}
      <View style={styles.links}>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL.terms)}>
          <Text style={styles.link}>Terms</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL.privacy)}>
          <Text style={styles.link}>Privacy</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel },
  content: { padding: space.s5, gap: space.s4, paddingTop: space.s8 },
  title: { color: color.text, fontFamily: face.strong, fontSize: 28, letterSpacing: -0.8 },
  group: { gap: space.s3 },
  plan: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: color.card, borderWidth: 1, borderColor: color.card, borderRadius: radius.group, paddingVertical: space.s3, paddingHorizontal: 14 },
  planOn: { borderColor: color.primary },
  planName: { color: color.text, fontFamily: face.strong, fontSize: 15 },
  perk: { color: color.text2, fontFamily: face.body, fontSize: 13 },
  planPrice: { color: color.text, fontFamily: face.body, fontSize: 15 },
  note: { color: color.text2, fontFamily: face.body, ...prose(14) },
  fine: { color: color.text3, fontFamily: face.body, ...prose(12) },
  links: { flexDirection: 'row', gap: space.s5 },
  link: { color: color.text2, fontFamily: face.body, fontSize: 13 }
});

export default inColumn(Paywall, Column.Form);
