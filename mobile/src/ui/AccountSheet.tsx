import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Reach } from '../account';
import { useApp } from '../app-state';
import { useBilling } from '../purchases/billing';
import { PaywallView } from '../purchases/paywall';
import { LEGAL } from '../legal';
import * as Linking from 'expo-linking';
import { color, space, type } from '../theme';
import { Button, ButtonLook } from './Button';
import { Sheet } from './Sheet';
import { SheetGroup, SheetLabel, SheetRow } from './SheetRow';

const PLAN_OF: Partial<Record<PaywallView, string>> = {
  [PaywallView.ManagedInStore]: 'Plan active',
  [PaywallView.ManagedOnWeb]: 'Plan managed on the web'
};

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { session, account, linked, signOut } = useApp();
  const { view } = useBilling();
  const known = account?.reach === Reach.Ok ? account.account : null;
  const go = (path: '/paywall' | '/connect' | '/settings' | '/login' | '/projects') => () => (onClose(), router.push(path));

  const out = () => (onClose(), void signOut());

  const where = linked.length ? linked.map((link) => `${link.label} ${link.online ? 'on' : 'off'}`).join(', ') : 'No place yet';

  return (
    <Sheet title="account" onClose={onClose}>
      {session ? (
        <View style={styles.who}>
          <Text style={type.title}>{known?.name ?? session.user.email}</Text>
          <Text style={styles.note}>{known?.email ?? session.user.email}</Text>
          {known ? <Text style={styles.note}>{known.org}</Text> : null}
        </View>
      ) : (
        <Button label="Sign in" onPress={go('/login')} />
      )}
      <SheetGroup>
        {session ? <SheetRow title="Plan" note={PLAN_OF[view] ?? 'No plan'} chevron onPress={go('/paywall')} /> : null}
        <SheetRow title="Where Feega runs" note={where} chevron onPress={go('/connect')} />
        <SheetRow title="Projects" chevron onPress={go('/projects')} />
        {session ? <SheetRow title="Settings" chevron onPress={go('/settings')} /> : null}
        <SheetRow title="Help" chevron onPress={() => void Linking.openURL(LEGAL.support)} />
      </SheetGroup>
      {session ? <Button label="Sign out" look={ButtonLook.Secondary} onPress={out} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  who: { gap: space.s1, paddingBottom: space.s2 },
  note: { ...type.body, color: color.text2 }
});
