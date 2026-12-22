import { User } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Reach } from '../account';
import { useApp } from '../app-state';
import { TAP, color, face, radius, space, type } from '../theme';
import { AccountSheet } from './AccountSheet';

const SIZE = 36;
const ICON = 18;
const HIT = (TAP - SIZE) / 2;

export function AccountPill() {
  const { account, session } = useApp();
  const [open, setOpen] = useState(false);
  const known = account?.reach === Reach.Ok ? account.account : null;
  const initial = (known?.name ?? session?.user.email ?? '').trim().charAt(0).toUpperCase();

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Account" hitSlop={HIT} onPress={() => setOpen(true)} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
        {session && initial ? <Text style={styles.initial}>{initial}</Text> : <User size={ICON} color={color.text} />}
      </Pressable>
      {open ? <AccountSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  pill: { width: SIZE, height: SIZE, marginHorizontal: space.s1, borderRadius: radius.full, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  initial: { ...type.label, fontFamily: face.strong, color: color.bright }
});
