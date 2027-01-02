import { Pencil, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIONS_WIDTH, Rest, clampDrag, offsetOf, settle } from '../state/swipe-row';
import { color, face, font, space } from '../theme';

const DRAG_START_PX = 10;
const SNAP_MS = 160;

type Props = { children: ReactNode; open: boolean; onOpen: () => void; onClose: () => void; onRename: () => void; onDelete: () => void; name: string; ground?: string };

export function SwipeRow({ children, open, onOpen, onClose, onRename, onDelete, name, ground = color.panel }: Props) {
  const x = useRef(new Animated.Value(0)).current;
  const rest = useRef(Rest.Closed);
  const latest = useRef({ onOpen, onClose });
  latest.current = { onOpen, onClose };

  const snap = (to: Rest) => {
    rest.current = to;
    Animated.timing(x, { toValue: offsetOf(to), duration: SNAP_MS, useNativeDriver: true }).start();
  };

  useEffect(() => snap(open ? Rest.Open : Rest.Closed), [open]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, move) => Math.abs(move.dx) > DRAG_START_PX && Math.abs(move.dx) > Math.abs(move.dy) * 2,
        onPanResponderMove: (_event, move) => x.setValue(clampDrag(rest.current, move.dx)),
        onPanResponderRelease: (_event, move) => {
          const next = settle(move.dx, rest.current);
          snap(next);
          next === Rest.Open ? latest.current.onOpen() : latest.current.onClose();
        },
        onPanResponderTerminate: () => snap(rest.current)
      }),
    [x]
  );

  return (
    <View style={[styles.wrap, { backgroundColor: ground }]}>
      <View style={styles.actions}>
        <Pressable style={[styles.action, styles.rename]} onPress={onRename} accessibilityRole="button" accessibilityLabel={`Rename ${name}`}>
          <Pencil size={18} color={color.text} />
          <Text style={styles.label}>Rename</Text>
        </Pressable>
        <Pressable style={[styles.action, styles.remove]} onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Delete ${name}`}>
          <Trash2 size={18} color={color.primaryInk} />
          <Text style={[styles.label, styles.removeLabel]}>Delete</Text>
        </Pressable>
      </View>
      <Animated.View style={[styles.front, { backgroundColor: ground }, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: color.panel },
  front: { backgroundColor: color.panel },
  actions: { position: 'absolute', top: 0, right: 0, bottom: 0, width: ACTIONS_WIDTH, flexDirection: 'row' },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s1, minWidth: 44 },
  rename: { backgroundColor: color.tile },
  remove: { backgroundColor: color.primary },
  label: { color: color.text, fontFamily: face.strong, fontSize: font.small },
  removeLabel: { color: color.primaryInk }
});
