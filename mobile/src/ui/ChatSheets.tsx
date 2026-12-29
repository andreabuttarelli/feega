import { Pencil, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { MAX_TITLE, newTitle } from '../state/rename';
import { color, face, font, leading, radius, space } from '../theme';
import { Button, ButtonLook } from './Button';
import { Sheet } from './Sheet';
import { SheetGroup, SheetRow } from './SheetRow';

type MenuProps = { title: string; onRename: () => void; onDelete: () => void; onClose: () => void };

export function ChatMenuSheet({ title, onRename, onDelete, onClose }: MenuProps) {
  return (
    <Sheet title={title} onClose={onClose}>
      <SheetGroup>
        <SheetRow title="Rename" lead={<Pencil size={16} color={color.text2} />} onPress={onRename} />
        <SheetRow title="Delete" lead={<Trash2 size={16} color={color.primary} />} onPress={onDelete} />
      </SheetGroup>
    </Sheet>
  );
}

type RenameProps = { current: string; failure: string; onSave: (title: string) => void; onClose: () => void };

export function RenameSheet({ current, failure, onSave, onClose }: RenameProps) {
  const [typed, setTyped] = useState(current);
  const title = newTitle(current, typed);

  return (
    <Sheet title="Rename chat" onClose={onClose}>
      <TextInput
        style={styles.input}
        value={typed}
        onChangeText={setTyped}
        autoFocus
        selectTextOnFocus
        maxLength={MAX_TITLE}
        returnKeyType="done"
        onSubmitEditing={() => title && onSave(title)}
        placeholder="Chat name"
        placeholderTextColor={color.text3}
        accessibilityLabel="Chat name"
      />
      {failure ? <Text style={styles.failure}>{failure}</Text> : null}
      <Button label="Save" disabled={title === null} onPress={() => title && onSave(title)} />
    </Sheet>
  );
}

type DeleteProps = { title: string; failure: string; onDelete: () => void; onClose: () => void };

export function DeleteSheet({ title, failure, onDelete, onClose }: DeleteProps) {
  return (
    <Sheet title="Delete this chat?" onClose={onClose}>
      <Text style={styles.warning}>"{title}" is removed from this project on your computer. This cannot be undone.</Text>
      {failure ? <Text style={styles.failure}>{failure}</Text> : null}
      <Button label="Delete chat" onPress={onDelete} />
      <Button label="Keep it" look={ButtonLook.Secondary} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { height: 48, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.input, borderWidth: 1, borderColor: color.fieldBorder, color: color.text, fontFamily: face.body, fontSize: font.body },
  warning: { color: color.text2, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b },
  failure: { color: color.errorInk, fontFamily: face.body, fontSize: font.label }
});
