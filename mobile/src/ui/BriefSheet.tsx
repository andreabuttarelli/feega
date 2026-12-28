import { StyleSheet, Text, View } from 'react-native';
import type { Brief } from '../transport/types';
import { color, space, type } from '../theme';
import { BriefFacts } from './BriefFacts';
import { Markdown } from './Markdown';
import { Sheet, SheetSize } from './Sheet';

type Props = { brief: Brief; onClose: () => void };

export function BriefSheet({ brief, onClose }: Props) {
  return (
    <Sheet title="details" onClose={onClose} size={SheetSize.Tall}>
      <View style={styles.document}>
        <Text style={type.title}>{brief.asks}</Text>
        <BriefFacts brief={brief} />
        {brief.details === '' ? null : (
          <View style={styles.details}>
            <Markdown source={brief.details} />
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  document: { gap: space.s4 },
  details: { paddingTop: space.s4, borderTopWidth: 1, borderTopColor: color.divider }
});
