import { Check, Pencil, Trash2, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { QueueRow } from '../state/queue';
import { color, face, font, radius, space } from '../theme';

type Props = { rows: QueueRow[]; onEdit: (id: string, text: string) => void; onRemove: (id: string) => void };

type Editing = { id: string; text: string } | null;

export function QueueList({ rows, onEdit, onRemove }: Props) {
  const [editing, setEditing] = useState<Editing>(null);

  if (rows.length === 0) {
    return null;
  }

  const save = () => {
    editing && (editing.text.trim() ? onEdit(editing.id, editing.text.trim()) : onRemove(editing.id));
    setEditing(null);
  };

  return (
    <View style={styles.list}>
      {rows.map((row) =>
        editing?.id === row.id ? (
          <View key={row.id} style={styles.card}>
            <TextInput style={styles.input} value={editing.text} onChangeText={(text) => setEditing({ id: row.id, text })} multiline autoFocus accessibilityLabel="Edit waiting message" />
            <View style={styles.actions}>
              <Pressable style={styles.button} onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel="Cancel edit">
                <X size={18} color={color.text2} />
              </Pressable>
              <Pressable style={styles.button} onPress={save} accessibilityRole="button" accessibilityLabel="Save edit">
                <Check size={18} color={color.accent} />
              </Pressable>
            </View>
          </View>
        ) : row.locked ? (
          <View key={row.id} style={[styles.card, styles.locked]}>
            <View style={styles.body}>
              <Text style={styles.text} numberOfLines={2}>{row.text}</Text>
              <Text style={styles.when}>{row.when}</Text>
            </View>
          </View>
        ) : (
          <View key={row.id} style={styles.card}>
            <Pressable style={styles.body} onPress={() => setEditing({ id: row.id, text: row.text })} accessibilityRole="button" accessibilityLabel={`Edit: ${row.text}`}>
              <Text style={styles.text} numberOfLines={2}>{row.text}</Text>
              <Text style={styles.when}>{row.when}</Text>
            </Pressable>
            <View style={styles.actions}>
              <Pressable style={styles.button} onPress={() => setEditing({ id: row.id, text: row.text })} accessibilityRole="button" accessibilityLabel="Edit waiting message">
                <Pencil size={16} color={color.text2} />
              </Pressable>
              <Pressable style={styles.button} onPress={() => onRemove(row.id)} accessibilityRole="button" accessibilityLabel="Remove waiting message">
                <Trash2 size={16} color={color.text2} />
              </Pressable>
            </View>
          </View>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.s2, paddingHorizontal: space.gutter, paddingBottom: space.s2 },
  card: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: space.s3, borderRadius: radius.lg, backgroundColor: color.input },
  locked: { opacity: 0.7 },
  body: { flex: 1, gap: space.s1, paddingVertical: space.s2 },
  text: { color: color.text, fontFamily: face.body, fontSize: font.label },
  when: { color: color.statusInk, fontFamily: face.body, fontSize: font.small },
  input: { flex: 1, minHeight: 44, color: color.text, fontFamily: face.body, fontSize: font.label, paddingVertical: space.s2 },
  actions: { flexDirection: 'row' },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }
});
