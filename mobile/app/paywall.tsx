import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { useBilling } from '../src/purchases/billing';
import { PaywallView, paywallViewOf } from '../src/purchases/paywall';
import { color, face, radius, space } from '../src/theme';
import { Column } from '../src/layout';
import { Button, ButtonLook } from '../src/ui/Button';
import { inColumn } from '../src/ui/Centered';

const TERMS_URL = 'https://www.feega.app/terms';
const PRIVACY_URL = 'https://www.feega.app/privacy';
const WEB_URL = 'https://oh.feega.app/app/settings/billing';

const PERKS = ['Collaborate with your team', 'The same plan as Feega on the web', 'Cancel any time in your store settings'];

const NOTES: Record<Exclude<PaywallView, PaywallView.Sell | PaywallView.Loading>, string> = {
  [PaywallView.ManagedOnWeb]: 'Your workspace already has pro, managed on the web. manage it at oh.feega.app.',
  [PaywallView.ManagedInStore]: 'Your workspace has pro through this store. manage it in your store subscriptions.',
  [PaywallView.OwnerOnly]: 'Only the workspace owner can upgrade. ask them.',
  [PaywallView.Unavailable]: 'Purchases are not available in this build. upgrade at oh.feega.app.'
};

const PACKAGE_LABEL: Record<string, string> = { MONTHLY: 'Monthly', ANNUAL: 'Yearly', WEEKLY: 'Weekly', LIFETIME: 'Lifetime' };

const labelOf = (item: PurchasesPackage): string => PACKAGE_LABEL[item.packageType] ?? item.product.title;

function Paywall() {
  const { entitlement, mode, packages, busy, note, loadPackages, buy, restore } = useBilling();
  const [chosen, setChosen] = useState<string | null>(null);
  const view = paywallViewOf({ entitlement, mode });
  const selling = view === PaywallView.Sell;
  const selected = packages.find((item) => item.identifier === chosen) ?? packages[0];

  useEffect(() => {
    selling && void loadPackages();
  }, [selling, loadPackages]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Feega Pro</Text>
      <View style={styles.perks}>
        {PERKS.map((perk) => (
          <Text key={perk} style={styles.perk}>
            {perk}
          </Text>
        ))}
      </View>
      {view === PaywallView.Loading ? <Text style={styles.note}>Checking your plan…</Text> : null}
      {view !== PaywallView.Sell && view !== PaywallView.Loading ? <Text style={styles.note}>{NOTES[view]}</Text> : null}
      {view === PaywallView.ManagedOnWeb || view === PaywallView.Unavailable ? <Button label="Open oh.feega.app" look={ButtonLook.Quiet} onPress={() => void Linking.openURL(WEB_URL)} /> : null}
      {selling ? (
        <View style={styles.group}>
          {packages.map((item) => (
            <Pressable key={item.identifier} accessibilityRole="button" accessibilityLabel={`${labelOf(item)} ${item.product.priceString}`} onPress={() => setChosen(item.identifier)} style={[styles.plan, item.identifier === selected?.identifier && styles.planOn]}>
              <Text style={styles.planName}>{labelOf(item)}</Text>
              <Text style={styles.planPrice}>{item.product.priceString}</Text>
            </Pressable>
          ))}
          {!packages.length ? <Text style={styles.note}>Loading plans…</Text> : null}
          <Button label={busy ? 'One moment' : 'Upgrade'} look={ButtonLook.Primary} disabled={busy || !selected} onPress={() => selected && void buy(selected)} />
          <Button label="Restore purchases" look={ButtonLook.Quiet} disabled={busy} onPress={() => void restore()} />
          <Text style={styles.fine}>The subscription renews until you cancel it in your store settings. payment is charged to your store account.</Text>
        </View>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      <View style={styles.links}>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(TERMS_URL)}>
          <Text style={styles.link}>Terms</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(PRIVACY_URL)}>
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
  perks: { gap: space.s2 },
  perk: { color: color.text2, fontFamily: face.body, fontSize: 15 },
  group: { gap: space.s3 },
  plan: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: color.card, borderWidth: 1, borderColor: color.card, borderRadius: radius.group, paddingVertical: space.s3, paddingHorizontal: 14 },
  planOn: { borderColor: color.primary },
  planName: { color: color.text, fontFamily: face.strong, fontSize: 15 },
  planPrice: { color: color.text, fontFamily: face.body, fontSize: 15 },
  note: { color: color.text2, fontFamily: face.body, fontSize: 14 },
  fine: { color: color.text3, fontFamily: face.body, fontSize: 12 },
  links: { flexDirection: 'row', gap: space.s5 },
  link: { color: color.text2, fontFamily: face.body, fontSize: 13 }
});

export default inColumn(Paywall, Column.Form);
