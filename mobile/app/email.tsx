import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EmailMode, EmailStep, canSubmit, needsPassword, submitEmail } from '../src/auth/email';
import { Column } from '../src/layout';
import { color, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { Field } from '../src/ui/kit/Inputs';
import { Screen } from '../src/ui/kit/Screen';
import { QuietLinks, type QuietLink } from '../src/ui/QuietLinks';

type Copy = { title: string; button: string; sent: string; links: { label: string; to: EmailMode }[] };

const COPY: Record<EmailMode, Copy> = {
  [EmailMode.SignIn]: {
    title: 'sign in',
    button: 'Sign in',
    sent: '',
    links: [
      { label: 'Forgot password?', to: EmailMode.Forgot },
      { label: 'Create an account', to: EmailMode.Create }
    ]
  },
  [EmailMode.Create]: { title: 'create account', button: 'Create account', sent: 'Open the link we sent to confirm it is you.', links: [{ label: 'I have an account', to: EmailMode.SignIn }] },
  [EmailMode.Forgot]: { title: 'new password', button: 'Send me a link', sent: 'Open the link on this phone to choose a new password.', links: [{ label: 'Just sign me in with a link', to: EmailMode.Link }] },
  [EmailMode.Link]: { title: 'sign in link', button: 'Send me a link', sent: 'Open the link on this phone to sign in.', links: [{ label: 'Use a password', to: EmailMode.SignIn }] }
};

export default function Email() {
  const [mode, setMode] = useState(EmailMode.SignIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];
  const ready = canSubmit(mode, { email, password }) && !busy;

  const go = (next: EmailMode) => {
    setMode(next);
    setProblem('');
    setSent(false);
  };

  const submit = async () => {
    if (!ready) {
      return;
    }

    setBusy(true);
    setProblem('');
    const reply = await submitEmail(mode, { email, password });
    setBusy(false);
    setSent(reply.step === EmailStep.CheckInbox);
    setProblem(reply.step === EmailStep.Refused ? reply.note : '');
  };

  const back = () => {
    if (mode === EmailMode.SignIn && !sent) {
      return false;
    }

    go(EmailMode.SignIn);

    return true;
  };

  if (sent) {
    return (
      <Screen title="check your email" onBack={back}>
        <Centered width={Column.Form} style={styles.column}>
          <Text style={styles.sub}>
            {copy.sent} It went to <Text style={styles.address}>{email.trim()}</Text>.
          </Text>
          <Button label="Back to sign in" look={ButtonLook.Secondary} onPress={() => go(EmailMode.SignIn)} />
        </Centered>
      </Screen>
    );
  }

  const links: QuietLink[] = copy.links.map(({ label, to }) => ({ label, onPress: () => go(to) }));

  return (
    <Screen title={copy.title} onBack={back}>
      <Centered width={Column.Form} style={styles.column}>
        <View style={styles.fields}>
          <Field
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            accessibilityLabel="Email"
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            keyboardType="email-address"
            returnKeyType={needsPassword(mode) ? 'next' : 'go'}
            onSubmitEditing={() => needsPassword(mode) || void submit()}
          />
          {needsPassword(mode) ? (
            <Field
              key={mode}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              accessibilityLabel="Password"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={mode === EmailMode.Create ? 'new-password' : 'current-password'}
              textContentType={mode === EmailMode.Create ? 'newPassword' : 'password'}
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
            />
          ) : null}
          {problem ? <Text style={styles.problem} accessibilityRole="alert">{problem}</Text> : null}
        </View>
        <Button label={busy ? 'One moment' : copy.button} look={ButtonLook.Primary} disabled={!ready} onPress={() => void submit()} />
        <QuietLinks links={links} />
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s4 },
  fields: { gap: space.s2 },
  problem: { ...type.label, color: color.statusInk, paddingTop: space.s1 },
  sub: { ...type.body, color: color.text2 },
  address: { color: color.text }
});
