import { ChevronLeft, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, face, font, radius, space } from '../theme';

export enum SheetSize {
  Short = 'short',
  Tall = 'tall'
}

const HEIGHT: Record<SheetSize, `${number}%`> = { [SheetSize.Short]: '55%', [SheetSize.Tall]: '88%' };

type Props = { title: string; onClose: () => void; onBack?: () => void; size?: SheetSize; children: ReactNode };

export function Sheet({ title, onClose, onBack, size = SheetSize.Short, children }: Props) {
  const { bottom } = useSafeAreaInsets();

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { maxHeight: HEIGHT[size], paddingBottom: Math.max(bottom, space.s4) }]}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            {onBack && (
              <Pressable style={styles.close} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
                <ChevronLeft size={20} color={color.text2} />
              </Pressable>
            )}
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color={color.text2} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color.scrim },
  sheet: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, backgroundColor: color.dialog },
  grabber: { alignSelf: 'center', width: 36, height: 4, marginTop: space.s2, borderRadius: radius.full, backgroundColor: color.lineStrong },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.s4, paddingRight: space.s2 },
  title: { flex: 1, color: color.text, fontFamily: face.strong, fontSize: font.body, paddingVertical: space.s3 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { gap: space.s3, paddingHorizontal: space.s4, paddingTop: space.s1 }
});
