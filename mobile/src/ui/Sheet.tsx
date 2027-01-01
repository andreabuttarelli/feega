import { ChevronLeft, X } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAP, color, radius, space, type } from '../theme';

const SWIPE_STARTS_PX = 8;
const SWIPE_CLOSES_PX = 60;

export const SHEET_SETTLE_MS = 450;

export enum SheetSize {
  Short = 'short',
  Tall = 'tall'
}

const HEIGHT: Record<SheetSize, `${number}%`> = { [SheetSize.Short]: '55%', [SheetSize.Tall]: '88%' };

export enum TitleCase {
  Lower = 'lower',
  Kept = 'kept'
}

type Props = { titleCase?: TitleCase; title: string; onClose: () => void; onBack?: () => void; size?: SheetSize; children: ReactNode };

export function Sheet({ title, onClose, onBack, size = SheetSize.Short, titleCase = TitleCase.Lower, children }: Props) {
  const { bottom } = useSafeAreaInsets();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, { dx, dy }) => dy > SWIPE_STARTS_PX && dy > Math.abs(dx),
        onPanResponderRelease: (_event, { dy }) => {
          dy > SWIPE_CLOSES_PX && onClose();
        }
      }),
    [onClose]
  );

  return (
    <Modal transparent animationType="slide" onRequestClose={onBack ?? onClose} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={[styles.sheet, { maxHeight: HEIGHT[size], paddingBottom: Math.max(bottom, space.s4) }]}>
          <View {...swipe.panHandlers}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            {onBack && (
              <Pressable style={[styles.close, styles.back]} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
                <ChevronLeft size={20} color={color.text2} />
              </Pressable>
            )}
            <Text style={styles.title} numberOfLines={2}>{titleCase === TitleCase.Kept ? title : title.toLowerCase()}</Text>
            <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
              <X size={18} color={color.text2} />
            </Pressable>
          </View>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const GRABBER_W = 36;

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color.scrim },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: color.dialog },
  grabber: { alignSelf: 'center', width: GRABBER_W, height: space.s1, marginTop: space.s2, borderRadius: radius.full, backgroundColor: color.lineStrong },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.gutter, paddingRight: space.s2 },
  title: { ...type.title, flex: 1, paddingVertical: space.s3 },
  close: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  back: { marginLeft: -space.s3 },
  body: { paddingHorizontal: space.gutter, paddingBottom: space.s4 }
});
