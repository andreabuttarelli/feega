import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../src/app-state';
import { appleAvailable, signInWithApple } from '../src/auth/apple';
import { finish } from '../src/auth/finish';
import { PASSWORD_NOTE, PasswordResult, passwordResultOf } from '../src/auth/password';
import { isCallback, Runtime } from '../src/auth/redirect';
import { redirectHere, runtimeHere } from '../src/auth/redirect-here';
import { supabase } from '../src/auth/supabase';
import { LEGAL } from '../src/legal';
import { color, radius, space, type } from '../src/theme';
import { Wordmark } from '../src/ui/Brand';
import { Column } from '../src/layout';
import { Centered } from '../src/ui/Centered';
import { Field } from '../src/ui/kit/Inputs';
import { Lead } from '../src/ui/kit/Header';
import { Screen } from '../src/ui/kit/Screen';
import { Button, ButtonLook } from '../src/ui/Button';
import { GithubLogo, GoogleLogo } from '../src/ui/Logos';
import { PixelCover } from '../src/ui/PixelCover';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

const COVER_HEIGHT = 120;
const COVER_SEED = 5;
const APPLE_BUTTON_HEIGHT = 48;

export default function Login() {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [password, setPassword] = useState('');
  const incoming = Linking.useURL();
  const [apple, setApple] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const { tryDemo } = useApp();

  useEffect(() => {
    appleAvailable().then(setApple, () => setApple(false));
  }, []);

  useEffect(() => {
    if (incoming && isCallback(incoming, redirectHere())) {
      finish(incoming).then((problem) => problem && setNote(problem));
    }
  }, [incoming]);

  const magic = async () => {
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectHere() } });
    setNote(error ? error.message : 'Check your email and open the link on this phone.');
  };

  const withPassword = async () => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    const result = passwordResultOf(error);
    result !== PasswordResult.SignedIn && setNote(PASSWORD_NOTE[result]);
  };

  const withApple = async () => {
    const problem = await signInWithApple();
    problem && setNote(problem);
  };

  const oauth = async (provider: Provider) => {
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectHere(), skipBrowserRedirect: runtimeHere() !== Runtime.Web } });
    if (error || !data.url) {
      setNote(error?.message ?? 'Could not start sign-in.');
      return;
    }

    if (runtimeHere() === Runtime.Web) {
      return;
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectHere());
    if (result.type !== 'success') {
      return;
    }

    const problem = await finish(result.url);
    problem && setNote(problem);
  };

  return (
    <Screen center={<Wordmark />} lead={Lead.None}>
      <Centered width={Column.Form} style={styles.column}>
        <PixelCover seed={COVER_SEED} height={COVER_HEIGHT} />
        <View style={styles.copy}>
          <Text style={type.title}>Your coding agents, on your phone</Text>
          <Text style={styles.sub}>Connect the computer they work on.</Text>
        </View>
        <Button label="Connect your computer" look={ButtonLook.Primary} onPress={() => router.push('/connect')} />

        <View style={styles.group}>
          <Text style={styles.sub}>Or sign in, to reach it from anywhere.</Text>
          {apple ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={radius.sm}
              style={styles.apple}
              onPress={() => void withApple()}
            />
          ) : null}
          <Button label="Continue with GitHub" look={ButtonLook.Secondary} icon={<GithubLogo fill={color.text} />} onPress={() => void oauth('github')} />
          <Button label="Continue with Google" look={ButtonLook.Secondary} icon={<GoogleLogo />} onPress={() => void oauth('google')} />
          {emailing ? (
            <>
              <Field value={email} onChangeText={setEmail} placeholder="you@email.com" autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
              <Field value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" />
              <Button label="Sign in" look={ButtonLook.Secondary} disabled={!email.includes('@') || !password} onPress={() => void withPassword()} />
              <Button label="Email me a link" look={ButtonLook.Secondary} disabled={!email.includes('@')} onPress={() => void magic()} />
            </>
          ) : (
            <Button label="Use email instead" look={ButtonLook.Plain} onPress={() => setEmailing(true)} />
          )}
        </View>
        {note ? <Text style={styles.note}>{note}</Text> : null}
        <Button label="Try the demo" look={ButtonLook.Plain} onPress={tryDemo} />
        <Text style={styles.legal}>
          By continuing you agree to the <Text style={styles.legalLink} onPress={() => void Linking.openURL(LEGAL.terms)}>Terms</Text> and the <Text style={styles.legalLink} onPress={() => void Linking.openURL(LEGAL.privacy)}>Privacy policy</Text>.
        </Text>
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s4 },
  copy: { gap: space.s2 },
  sub: { ...type.body, color: color.text2 },
  group: { gap: space.s2 },
  apple: { height: APPLE_BUTTON_HEIGHT },
  note: { ...type.body, color: color.statusInk },
  legal: { ...type.small, color: color.text3 },
  legalLink: { color: color.text2, textDecorationLine: 'underline' }
});
