import { router } from 'expo-router';
import { Blocks } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { color, radius, space } from '../theme';
import { AppsPanel } from './AppsPanel';
import { Sheet, SheetSize } from './Sheet';

const SIZE = 40;
const ICON = 20;

export function ConnectButton() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const signIn = () => {
    close();
    router.push('/login');
  };

  return (
    <>
      <Pressable style={styles.button} hitSlop={space.s1} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Connect apps">
        <Blocks size={ICON} color={color.text} strokeWidth={2} />
      </Pressable>
      {open ? (
        <Sheet title="Connect apps" size={SheetSize.Tall} onClose={close}>
          <AppsPanel onSignIn={signIn} />
        </Sheet>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: color.card }
});
