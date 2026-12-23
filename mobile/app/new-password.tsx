import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useApp } from '../src/app-state';
import { setNewPassword } from '../src/auth/email';
import { Column } from '../src/layout';
import { color, space, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { Centered } from '../src/ui/Centered';
import { Field } from '../src/ui/kit/Inputs';
import { Screen } from '../src/ui/kit/Screen';

export default function NewPassword() {
  const { recovered } = useApp();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const refused = await setNewPassword(password);
    setBusy(false);
    setProblem(refused ?? '');
    refused === null && recovered();
  };

  return (
    <Screen title="choose a new password">
      <Centered width={Column.Form} style={styles.column}>
        <Field value={password} onChangeText={setPassword} placeholder="New password" accessibilityLabel="New password" autoFocus secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={() => password && void save()} />
        {problem ? <Text style={styles.problem} accessibilityRole="alert">{problem}</Text> : null}
        <Button label={busy ? 'One moment' : 'Save password'} disabled={!password || busy} onPress={() => void save()} />
        <Button label="Keep the old one" look={ButtonLook.Plain} onPress={recovered} />
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s4 },
  problem: { ...type.label, color: color.statusInk }
});
