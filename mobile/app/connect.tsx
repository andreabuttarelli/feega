import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useOffer } from '../src/purchases/use-offer';
import { CloudStep } from '../src/start/cloud-step';
import { useCloud } from '../src/start/use-cloud';
import { color, type } from '../src/theme';
import { Button, ButtonLook } from '../src/ui/Button';
import { OwnComputerSheet } from '../src/ui/OwnComputerSheet';
import { Stage } from '../src/ui/Stage';

const NOTHING_TO_INSTALL = 'Nothing to install';

export default function Connect() {
  const { step, note, busy, go } = useCloud();
  const { offer } = useOffer();
  const [own, setOwn] = useState(false);
  const cloudShown = step !== CloudStep.None;
  const perk = step === CloudStep.Checkout && offer?.trial ? `${NOTHING_TO_INSTALL}, ${offer.trial} free` : NOTHING_TO_INSTALL;

  return (
    <Stage title={'where should\nfeega run?'} note={cloudShown ? undefined : 'On the computer your projects are on.'}>
      {note ? <Text style={styles.status} accessibilityRole="alert">{note}</Text> : null}
      {cloudShown ? (
        <>
          <Button label="Continue with Feega Cloud" disabled={busy || step === CloudStep.Wait} onPress={go} />
          <Text style={styles.perk}>{perk}</Text>
        </>
      ) : null}
      <Button label="Use your own computer" look={cloudShown ? ButtonLook.Secondary : ButtonLook.Primary} onPress={() => setOwn(true)} />
      {own ? <OwnComputerSheet onClose={() => setOwn(false)} /> : null}
    </Stage>
  );
}

const styles = StyleSheet.create({
  status: { ...type.body, color: color.statusInk },
  perk: { ...type.label, color: color.text2, textAlign: 'center' }
});
