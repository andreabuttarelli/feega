import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { POLICY_ROWS, confirmOf, type Policy } from '../state/policy';
import { color, face, font, leading, space } from '../theme';
import { Button, ButtonLook } from './Button';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';

type Props = { policy: Policy; onChoose: (policy: Policy) => void; onClose: () => void };

export function PolicySheet({ policy, onChoose, onClose }: Props) {
  const [asking, setAsking] = useState<Policy | null>(null);
  const confirm = asking === null ? null : confirmOf(policy, asking);

  const pick = (next: Policy) => {
    if (next === policy) {
      return;
    }

    if (confirmOf(policy, next)) {
      setAsking(next);

      return;
    }

    onChoose(next);
    onClose();
  };

  if (asking !== null && confirm) {
    return (
      <Sheet title={confirm.title} onClose={() => setAsking(null)}>
        <Text style={styles.body}>{confirm.body}</Text>
        <View style={styles.buttons}>
          <Button label={confirm.action} look={ButtonLook.Primary} onPress={() => (onChoose(asking), onClose())} />
          <Button label="Keep it as it is" look={ButtonLook.Secondary} onPress={() => setAsking(null)} />
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet title="Approvals" onClose={onClose}>
      {POLICY_ROWS.map((row) => (
        <SheetRow key={row.id} title={row.name} note={row.hint} selected={row.id === policy} onPress={() => pick(row.id)} />
      ))}
      <Text style={styles.hint}>Shared with the editor on your computer.</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { color: color.text, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  buttons: { gap: space.s2, paddingBottom: space.s2 },
  hint: { color: color.text3, fontFamily: face.body, fontSize: font.label, paddingBottom: space.s2 }
});
