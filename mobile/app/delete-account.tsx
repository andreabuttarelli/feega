import { appleCodeNow, signedInWithApple } from '../src/auth/apple';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { deleteMyAccount, Deletion } from '../src/account';
import { useApp } from '../src/app-state';
import { color, space, type } from '../src/theme';
import { Column } from '../src/layout';
import { Button, ButtonLook } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { Field } from '../src/ui/kit/Inputs';
import { Screen } from '../src/ui/kit/Screen';

const CONFIRM_WORD = 'DELETE';
const SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

const RESULT_NOTE: Record<Exclude<Deletion, Deletion.Deleted>, string> = {
  [Deletion.SignInAgain]: 'For your safety, sign in again, then delete your account.',
  [Deletion.NeedsNewOwner]: 'A team of yours has other members and no other owner. Make someone an owner on the web first.',
  [Deletion.Failed]: 'Could not delete the account. Try again.'
};

export default function DeleteAccount() {
  const { api, session, signOut } = useApp();
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const remove = async () => {
    const current = api();
    if (!current) {
      return;
    }

    setBusy(true);
    const code = signedInWithApple(session?.user) ? await appleCodeNow() : null;
    const result = await deleteMyAccount(current, code);
    setBusy(false);

    if (result === Deletion.Deleted) {
      await signOut();
      return;
    }

    setNote(RESULT_NOTE[result]);
    result === Deletion.SignInAgain && (await signOut());
  };

  const footer = (
    <>
      <Button label={busy ? 'One moment' : 'Delete my account'} look={ButtonLook.Danger} disabled={busy || typed !== CONFIRM_WORD} onPress={() => void remove()} />
      <Button label="Keep my account" look={ButtonLook.Primary} onPress={() => router.back()} />
    </>
  );

  return (
    <Screen title="delete account" footer={footer}>
      <Centered width={Column.Form} style={styles.column}>
        <Text style={styles.text}>Deleted now: your account, your profile, the teams where you are the only member, and their files and plans. A web plan of those teams ends at the end of its paid period. It cannot be undone.</Text>
        <Text style={styles.text}>Kept: invoices and payment records, for 10 years, because Italian tax law requires it. A team with other members stays with them.</Text>
        {Platform.OS === 'ios' ? (
          <>
            <Text style={styles.text}>If you bought a credit plan in the app, deleting your account does not cancel it. Only you can cancel it, in your Apple subscriptions.</Text>
            <Button label="Open Apple subscriptions" look={ButtonLook.Secondary} onPress={() => void Linking.openURL(SUBSCRIPTIONS_URL)} />
          </>
        ) : null}
        <Field value={typed} onChangeText={setTyped} placeholder={`Type ${CONFIRM_WORD} to confirm`} autoCapitalize="characters" autoCorrect={false} />
        {note ? <Text style={styles.text}>{note}</Text> : null}
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s4 },
  text: { ...type.body, color: color.text2 }
});
