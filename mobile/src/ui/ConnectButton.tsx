import { router } from 'expo-router';
import { Blocks } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { BAR_HEIGHT } from '../state/float-bar';
import { color } from '../theme';
import { AppsPanel } from './AppsPanel';
import { barLook } from './bar-look';
import { Sheet, SheetSize } from './Sheet';

const ICON = 22;

export function ConnectButton() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const signIn = () => {
    close();
    router.push('/login');
  };

  return (
    <>
      <Pressable style={styles.button} onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Connect apps">
        <Blocks size={ICON} color={color.bright} strokeWidth={2} />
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
  button: { ...barLook, width: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' }
});
