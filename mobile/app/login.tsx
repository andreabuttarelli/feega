import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { AUTH_REDIRECT, sessionFromCallback } from '../src/auth/callback';
import { useApp } from '../src/app-state';
import { supabase } from '../src/auth/supabase';
import { color, font, radius, space } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

async function finish(link: string): Promise<string | null> {
  const result = sessionFromCallback(link);
  if (result.kind === 'error') {
    return result.message;
  }

  const { error } =
    result.kind === 'tokens'
      ? await supabase.auth.setSession({ access_token: result.accessToken, refresh_token: result.refreshToken })
      : await supabase.auth.exchangeCodeForSession(result.code);

  return error?.message ?? null;
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const incoming = Linking.useURL();
  const { tryDemo } = useApp();

  useEffect(() => {
    if (incoming && incoming.startsWith(AUTH_REDIRECT)) {
      finish(incoming).then((problem) => problem && setNote(problem));
    }
  }, [incoming]);

  const magic = async () => {
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: AUTH_REDIRECT } });
    setNote(error ? error.message : 'Check your email and open the link on this phone.');
  };

  const oauth = async (provider: Provider) => {
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true } });
    if (error || !data.url) {
      setNote(error?.message ?? 'Could not start sign-in.');
      return;
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
    if (result.type !== 'success') {
      return;
    }

    const problem = await finish(result.url);
    problem && setNote(problem);
  };

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Sign in to Feega</Text>
      <View style={styles.group}>
        <Button label="Continue with GitHub" onPress={() => void oauth('github')} />
        <Button label="Continue with Google" look={ButtonLook.Quiet} onPress={() => void oauth('google')} />
      </View>
      <View style={styles.group}>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor={color.text3} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
        <Button label="Email me a link" look={ButtonLook.Quiet} disabled={!email.includes('@')} onPress={() => void magic()} />
      </View>
      <Button label="Try the demo" look={ButtonLook.Quiet} onPress={tryDemo} />
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.panel, padding: space.s6, paddingTop: 96, gap: space.s6 },
  title: { color: color.text, fontSize: 32, fontWeight: '650' as never, letterSpacing: -0.6 },
  group: { gap: space.s2 },
  input: { height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: color.fieldBorder, backgroundColor: color.input, color: color.text, paddingHorizontal: space.s3, fontSize: font.body },
  note: { color: color.text2, fontSize: font.md }
});
