import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { Field } from '../src/ui/kit/Inputs';
import { Lead } from '../src/ui/kit/Header';
import { Body, Screen } from '../src/ui/kit/Screen';
import { Button, ButtonLook } from '../src/ui/Button';
import { GithubLogo, GoogleLogo } from '../src/ui/Logos';
import { PixelCover } from '../src/ui/PixelCover';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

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
  const { bottom } = useSafeAreaInsets();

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
    <Screen center={<Wordmark />} lead={Lead.None} body={Body.Fixed}>
      <KeyboardAvoidingView style={styles.column} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.art}>
          <PixelCover seed={COVER_SEED} alive />
        </View>
        <View style={[styles.actions, { paddingBottom: Math.max(bottom, space.s4) }]}>
          <View style={styles.copy}>
            <Text style={type.large}>your coding agents, on your phone</Text>
          </View>
          <Button label="Connect your computer" look={ButtonLook.Primary} onPress={() => router.push('/connect')} />
          <View style={styles.providers}>
            {apple ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={radius.sm}
                style={styles.apple}
                onPress={() => void withApple()}
              />
            ) : null}
            <View style={styles.fill}>
              <Button label="GitHub" look={ButtonLook.Secondary} icon={<GithubLogo fill={color.text} />} onPress={() => void oauth('github')} />
            </View>
            <View style={styles.fill}>
              <Button label="Google" look={ButtonLook.Secondary} icon={<GoogleLogo />} onPress={() => void oauth('google')} />
            </View>
          </View>
          {emailing ? (
            <>
              <Field value={email} onChangeText={setEmail} placeholder="you@email.com" autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
              <Field value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" />
              <Button label="Sign in" look={ButtonLook.Secondary} disabled={!email.includes('@') || !password} onPress={() => void withPassword()} />
              <Button label="Email me a link" look={ButtonLook.Secondary} disabled={!email.includes('@')} onPress={() => void magic()} />
            </>
          ) : (
            <View style={styles.more}>
              <Button label="Use email" look={ButtonLook.Plain} onPress={() => setEmailing(true)} />
              <Button label="Try the demo" look={ButtonLook.Plain} onPress={tryDemo} />
            </View>
          )}
          {note ? <Text style={styles.note}>{note}</Text> : null}
          <Text style={styles.legal}>
            By continuing you agree to the <Text style={styles.legalLink} onPress={() => void Linking.openURL(LEGAL.terms)}>Terms</Text> and the <Text style={styles.legalLink} onPress={() => void Linking.openURL(LEGAL.privacy)}>Privacy policy</Text>.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1 },
  art: { flex: 1, paddingHorizontal: space.gutter, paddingBottom: space.s4 },
  actions: { paddingHorizontal: space.gutter, gap: space.s3 },
  copy: { gap: space.s2 },
  providers: { flexDirection: 'row', gap: space.s2 },
  fill: { flex: 1 },
  more: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -space.s4 },
  apple: { flex: 1, height: APPLE_BUTTON_HEIGHT },
  note: { ...type.body, color: color.statusInk },
  legal: { ...type.small, color: color.text3 },
  legalLink: { color: color.text2, textDecorationLine: 'underline' }
});
