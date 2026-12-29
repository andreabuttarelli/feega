import { Clock, X } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SHELL_TOKENS } from '../../../../packages/desktop-ui/src/shell';
import { Decision } from '../../../../packages/swipe-model/src';
import type { Column } from '../../layout';
import { countOf } from '../../swipes/count';
import { color, space, type } from '../../theme';
import { WebZoom } from '../Centered';
import { DeckView } from '../DeckView';
import { useDeck } from '../DeckProvider';
import { HeaderAction } from '../kit/Header';
import type { CardHandle } from '../SwipeCard';
import { SWIPES_TALLEST, swipesWidth } from './fit';

const ICON = 20;

export function SwipesOverlay({ column, onClose }: { column: Column; onClose: () => void }) {
  const { waiting } = useDeck();
  const { top, bottom } = useSafeAreaInsets();
  const card = useRef<CardHandle>(null);
  const maxWidth = swipesWidth(useWindowDimensions(), column);

  useEffect(() => {
    waiting === 0 && onClose();
  }, [waiting]);

  return (
    <View style={[styles.scrim, { paddingTop: top + space.s6, paddingBottom: bottom + space.s6 }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close swipes" />
      <View style={[styles.column, { maxWidth }]}>
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">{countOf(waiting)}</Text>
          <HeaderAction label="Later" onPress={() => card.current?.fling(Decision.Later)}>
            <Clock size={ICON} color={color.text} />
          </HeaderAction>
          <HeaderAction label="Close" onPress={onClose}>
            <X size={ICON} color={color.text} />
          </HeaderAction>
        </View>
        <DeckView card={card} webZoom={WebZoom.Off} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s6, backgroundColor: color.scrim },
  column: { flex: 1, width: '100%', maxHeight: SWIPES_TALLEST, borderRadius: SHELL_TOKENS.paneRadius, overflow: 'hidden', backgroundColor: color.panel },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s2, height: SHELL_TOKENS.headHeight, paddingHorizontal: space.s4 },
  title: { ...type.title, flex: 1 }
});
