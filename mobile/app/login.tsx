import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Mail } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useApp } from '../src/app-state';
import { appleAvailable, signInWithApple } from '../src/auth/apple';
import { finish } from '../src/auth/finish';
import { isCallback, Runtime } from '../src/auth/redirect';
import { redirectHere, runtimeHere } from '../src/auth/redirect-here';
import { supabase } from '../src/auth/supabase';
import { color, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { LegalLine } from '../src/ui/LegalLine';
import { AppleLogo, GithubLogo, GoogleLogo } from '../src/ui/Logos';
import { QuietLinks } from '../src/ui/QuietLinks';
import { Stage } from '../src/ui/Stage';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

const MAIL_ICON = 20;

export default function Login() {
  const { tryDemo } = useApp();
  const incoming = Linking.useURL();
  const [note, setNote] = useState('');
  const [apple, setApple] = useState(false);

  useEffect(() => {
    appleAvailable().then(setApple, () => setApple(false));
  }, []);

  useEffect(() => {
    if (incoming && isCallback(incoming, redirectHere())) {
      finish(incoming).then((problem) => problem && setNote(problem));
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

    setNote((await finish(result.url)) ?? '');
  };

  const demo = () => {
    tryDemo();
    router.replace('/');
  };

  return (
    <Stage title={'your coding agents,\non your phone'}>
      {note ? <Text style={styles.note} accessibilityRole="alert">{note}</Text> : null}
      {apple ? <Button label="Continue with Apple" look={ButtonLook.Light} icon={<AppleLogo fill={color.paperInk} />} onPress={() => void withApple()} /> : null}
      <Button label="Continue with Google" look={ButtonLook.Secondary} icon={<GoogleLogo />} onPress={() => void oauth('google')} />
      <Button label="Continue with GitHub" look={ButtonLook.Secondary} icon={<GithubLogo fill={color.text} />} onPress={() => void oauth('github')} />
      <Button label="Continue with email" look={ButtonLook.Secondary} icon={<Mail size={MAIL_ICON} color={color.text} />} onPress={() => router.push('/email')} />
      <QuietLinks
        links={[
          { label: 'Continue without an account', onPress: () => router.push('/connect') },
          { label: 'Try the demo', onPress: demo }
        ]}
      />
      <LegalLine />
    </Stage>
  );
}

const styles = StyleSheet.create({
  note: { ...type.body, color: color.statusInk }
});
