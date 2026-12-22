import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { color, face, font, radius, space } from '../theme';
import { Button } from './Button';
import { Sheet, SheetSize } from './Sheet';

type Props = { about: string; onSend: (say: string) => void; onClose: () => void };

export function TweakSheet({ about, onSend, onClose }: Props) {
  const [say, setSay] = useState('');

  return (
    <Sheet title={`Tweak: ${about}`} onClose={onClose} size={SheetSize.Short}>
      <TextInput
        style={styles.input}
        value={say}
        onChangeText={setSay}
        placeholder="What should change?"
        placeholderTextColor={color.text3}
        multiline
        autoFocus
        accessibilityLabel="What should change"
      />
      <Button label="Send" disabled={say.trim() === ''} onPress={() => onSend(say.trim())} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 96, padding: space.s3, borderWidth: 1, borderColor: color.fieldBorder, borderRadius: radius.lg, backgroundColor: color.input, color: color.text, fontFamily: face.body, fontSize: font.body, textAlignVertical: 'top' }
});
