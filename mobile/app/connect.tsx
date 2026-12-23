import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useCloud } from '../src/start/use-cloud';
import { color, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { AccountPill } from '../src/ui/AccountPill';
import { OwnComputerSheet } from '../src/ui/OwnComputerSheet';
import { Stage } from '../src/ui/Stage';

export default function Connect() {
  const { note, busy, go } = useCloud();
  const [own, setOwn] = useState(false);

  return (
    <Stage title={'where should\nfeega run?'} actions={[<AccountPill key="account" />]}>
      {note ? <Text style={styles.status} accessibilityRole="alert">{note}</Text> : null}
      <Button label="Continue in the cloud" disabled={busy} onPress={go} />
      <Text style={styles.or}>or</Text>
      <Button label="Use your own computer" look={ButtonLook.Secondary} onPress={() => setOwn(true)} />
      {own ? <OwnComputerSheet onClose={() => setOwn(false)} /> : null}
    </Stage>
  );
}

const styles = StyleSheet.create({
  status: { ...type.body, color: color.statusInk },
  or: { ...type.small, color: color.text3, textAlign: 'center' }
});
