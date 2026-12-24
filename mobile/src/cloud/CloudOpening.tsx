import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OpeningScreen } from '../editor/OpeningScreen';
import { color, space, type } from '../theme';
import { Button, ButtonLook } from '../ui/Button';
import { LimitScreen } from './LimitScreen';
import type { Shown } from './use-open';

type Props = { shown: Shown | null; onRetry: () => void; onLeave: () => void; onStop: (projectId: string) => void };

export function CloudOpening({ shown, onRetry, onLeave, onStop }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={shown !== null} animationType="fade" presentationStyle="fullScreen" onRequestClose={onLeave}>
      <View style={styles.root} accessibilityLabel="opening project">
        {shown?.limit ? (
          <View style={[styles.limit, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <LimitScreen payload={shown.limit} onLeave={onLeave} onStop={onStop} />
          </View>
        ) : shown?.failure ? (
          <View style={[styles.center, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <Text style={styles.line}>{shown.failure}</Text>
            <Button label="Try again" onPress={onRetry} />
            <Button label="Back to projects" look={ButtonLook.Secondary} onPress={onLeave} />
          </View>
        ) : shown ? (
          <OpeningScreen name={shown.name} opening={shown.opening} onLeave={onLeave} />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter },
  limit: { flex: 1 },
  line: { ...type.body, textAlign: 'center' }
});
