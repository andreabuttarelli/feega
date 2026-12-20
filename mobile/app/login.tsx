import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../src/app-state';
import { AUTH_REDIRECT, sessionFromCallback } from '../src/auth/callback';
import { supabase } from '../src/auth/supabase';
import { brand, face, space } from '../src/theme';
import { Wordmark } from '../src/ui/Brand';
import { Button, ButtonLook } from '../src/ui/Button';
import { GithubLogo, GoogleLogo } from '../src/ui/Logos';
import { PixelCover } from '../src/ui/PixelCover';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

const COVER_HEIGHT = 150;
const COVER_SEED = 5;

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
    setNote(error ? error.message : 'check your email and open the link on this phone.');
  };

  const oauth = async (provider: Provider) => {
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true } });
    if (error || !data.url) {
      setNote(error?.message ?? 'could not start sign-in.');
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
      <Wordmark />
      <PixelCover seed={COVER_SEED} height={COVER_HEIGHT} />
      <Text style={styles.title}>sign in</Text>
      <View style={styles.group}>
        <Button label="continue with github" look={ButtonLook.White} icon={<GithubLogo />} onPress={() => void oauth('github')} />
        <Button label="continue with google" look={ButtonLook.Outline} icon={<GoogleLogo />} onPress={() => void oauth('google')} />
      </View>
      <View style={styles.group}>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor={brand.ink3} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
        <Button label="email me a link" look={ButtonLook.Outline} disabled={!email.includes('@')} onPress={() => void magic()} />
      </View>
      <Button label="try the demo" look={ButtonLook.Orange} onPress={tryDemo} />
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: brand.bg, paddingHorizontal: space.s5, paddingTop: 64, gap: space.s4 },
  title: { color: brand.ink, fontFamily: face.serif, fontSize: 56, lineHeight: 54, letterSpacing: -2.2 },
  group: { gap: space.s2 },
  input: { height: 52, borderRadius: 999, borderWidth: 1, borderColor: brand.lineStrong, color: brand.ink, paddingHorizontal: space.s5, fontFamily: face.body, fontSize: 17 },
  note: { color: brand.ink2, fontFamily: face.body, fontSize: 15 }
});
