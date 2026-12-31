import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Mail } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { signInWithApple } from '../src/auth/apple';
import { finish } from '../src/auth/finish';
import { isCallback, Runtime } from '../src/auth/redirect';
import { redirectHere, runtimeHere } from '../src/auth/redirect-here';
import { supabase } from '../src/auth/supabase';
import { useApple } from '../src/auth/use-apple';
import { color, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { AppleLogo, GithubLogo, GoogleLogo } from '../src/ui/Logos';
import { StartStage } from '../src/ui/StartStage';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

const MAIL_ICON = 20;
const ENTERING = 'Signing you in…';

export default function Login() {
  const incoming = Linking.useURL();
  const [note, setNote] = useState('');
  const apple = useApple();
  const [entering, setEntering] = useState(false);

  const entered = useRef('');

  const enter = async (link: string) => {
    if (entered.current === link) {
      return;
    }

    entered.current = link;
    setEntering(true);
    setNote('');
    const problem = await finish(link);
    if (problem) {
      setNote(problem);
      setEntering(false);
    }
  };

  useEffect(() => {
    if (incoming && isCallback(incoming, redirectHere())) {
      void enter(incoming);
    }
  }, [incoming]);

  const withApple = async () => setNote((await signInWithApple()) ?? '');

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

    await enter(result.url);
  };

  return (
    <StartStage title={'design in\nyour codebase'} note="You ask, your agent changes, you approve." skip={() => router.push('/connect')}>
      {entering ? <Text style={styles.entering} accessibilityLiveRegion="polite">{ENTERING}</Text> : null}
      {note ? <Text style={styles.note} accessibilityRole="alert">{note}</Text> : null}
      {apple ? <Button label="Continue with Apple" look={ButtonLook.Light} icon={<AppleLogo fill={color.paperInk} />} disabled={entering} onPress={() => void withApple()} /> : null}
      <Button label="Continue with Google" look={ButtonLook.Secondary} icon={<GoogleLogo />} disabled={entering} onPress={() => void oauth('google')} />
      <Button label="Continue with GitHub" look={ButtonLook.Secondary} icon={<GithubLogo fill={color.text} />} disabled={entering} onPress={() => void oauth('github')} />
      <Button label="Continue with email" look={ButtonLook.Secondary} icon={<Mail size={MAIL_ICON} color={color.text} />} disabled={entering} onPress={() => router.push('/email')} />
    </StartStage>
  );
}

const styles = StyleSheet.create({
  note: { ...type.body, color: color.errorInk },
  entering: { ...type.body, color: color.text2, textAlign: 'center' }
});
