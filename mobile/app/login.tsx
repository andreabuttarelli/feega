import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Mail } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { appleAvailable, signInWithApple } from '../src/auth/apple';
import { finish } from '../src/auth/finish';
import { isCallback, Runtime } from '../src/auth/redirect';
import { redirectHere, runtimeHere } from '../src/auth/redirect-here';
import { supabase } from '../src/auth/supabase';
import { color, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { FeegoFace } from '../src/ui/FeegoFace';
import { LegalLine } from '../src/ui/LegalLine';
import { AppleLogo, GithubLogo, GoogleLogo } from '../src/ui/Logos';
import { QuietLinks } from '../src/ui/QuietLinks';
import { Stage } from '../src/ui/Stage';

WebBrowser.maybeCompleteAuthSession();

type Provider = 'github' | 'google';

const MAIL_ICON = 20;
const ENTERING = 'Signing you in…';

const FACES = [
  { below: 720, size: 96 },
  { below: 1000, size: 168 },
  { below: Infinity, size: 224 }
];

export default function Login() {
  const incoming = Linking.useURL();
  const [note, setNote] = useState('');
  const [apple, setApple] = useState(false);
  const [entering, setEntering] = useState(false);
  const { height } = useWindowDimensions();
  const faceSize = FACES.find((one) => height < one.below)!.size;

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
    appleAvailable().then(setApple, () => setApple(false));
  }, []);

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
    <Stage title={'design your site\nby talking'} note="You ask, Feego changes, you approve." art={<View style={styles.face}><FeegoFace size={faceSize} /></View>}>
      {entering ? <Text style={styles.entering} accessibilityLiveRegion="polite">{ENTERING}</Text> : null}
      {note ? <Text style={styles.note} accessibilityRole="alert">{note}</Text> : null}
      {apple ? <Button label="Continue with Apple" look={ButtonLook.Light} icon={<AppleLogo fill={color.paperInk} />} disabled={entering} onPress={() => void withApple()} /> : null}
      <Button label="Continue with Google" look={ButtonLook.Secondary} icon={<GoogleLogo />} disabled={entering} onPress={() => void oauth('google')} />
      <View style={styles.pair}>
        <View style={styles.half}>
          <Button label="GitHub" look={ButtonLook.Secondary} icon={<GithubLogo fill={color.text} />} disabled={entering} onPress={() => void oauth('github')} />
        </View>
        <View style={styles.half}>
          <Button label="Email" look={ButtonLook.Secondary} icon={<Mail size={MAIL_ICON} color={color.text} />} disabled={entering} onPress={() => router.push('/email')} />
        </View>
      </View>
      <QuietLinks
        links={[{ label: 'Continue without an account', onPress: () => router.push('/connect') }]}
      />
      <LegalLine />
    </Stage>
  );
}

const styles = StyleSheet.create({
  note: { ...type.body, color: color.statusInk },
  entering: { ...type.body, color: color.text2, textAlign: 'center' },
  face: { alignItems: 'center' },
  pair: { flexDirection: 'row', gap: space.s2 },
  half: { flex: 1 }
});
