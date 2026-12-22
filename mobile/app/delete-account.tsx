import { appleCodeNow, signedInWithApple } from '../src/auth/apple';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { deleteMyAccount, Deletion } from '../src/account';
import { useApp } from '../src/app-state';
import { color, face, prose, radius, space } from '../src/theme';
import { Column } from '../src/layout';
import { Button, ButtonLook } from '../src/ui/Button';
import { inColumn } from '../src/ui/Centered';

const CONFIRM_WORD = 'DELETE';
const SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

const RESULT_NOTE: Record<Exclude<Deletion, Deletion.Deleted>, string> = {
  [Deletion.SignInAgain]: 'For your safety, sign in again, then delete your account.',
  [Deletion.NeedsNewOwner]: 'A team of yours has other members and no other owner. Make someone an owner on the web first.',
  [Deletion.Failed]: 'Could not delete the account. Try again.'
};

function DeleteAccount() {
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

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Delete your account</Text>
      <Text style={styles.text}>Deleted now: your account, your profile, the teams where you are the only member, and their files and plans. A web plan of those teams ends at the end of its paid period. It cannot be undone.</Text>
      <Text style={styles.text}>Kept: invoices and payment records, for 10 years, because Italian tax law requires it. A team with other members stays with them.</Text>
      {Platform.OS === 'ios' ? (
        <>
          <Text style={styles.text}>If you bought a credit plan in the app, deleting your account does not cancel it. Only you can cancel it, in your Apple subscriptions.</Text>
          <Button label="Open Apple subscriptions" look={ButtonLook.Quiet} onPress={() => void Linking.openURL(SUBSCRIPTIONS_URL)} />
        </>
      ) : null}
      <TextInput style={styles.input} value={typed} onChangeText={setTyped} placeholder={`Type ${CONFIRM_WORD} to confirm`} placeholderTextColor={color.text3} autoCapitalize="characters" autoCorrect={false} />
      <Button label={busy ? 'One moment' : 'Delete my account'} look={ButtonLook.Primary} disabled={busy || typed !== CONFIRM_WORD} onPress={() => void remove()} />
      <Button label="Keep my account" look={ButtonLook.Link} onPress={() => router.back()} />
      {note ? <Text style={styles.text}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, padding: space.s5, paddingTop: space.s8, gap: space.s4 },
  title: { color: color.text, fontFamily: face.strong, fontSize: 28, letterSpacing: -0.8 },
  text: { color: color.text2, fontFamily: face.body, ...prose(14) },
  input: { height: 44, borderRadius: radius.lg, backgroundColor: color.card, color: color.text, paddingHorizontal: space.s3, fontFamily: face.body, fontSize: 15 }
});

export default inColumn(DeleteAccount, Column.Form);
