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
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]} accessibilityLabel="opening project">
        {shown?.limit ? (
          <LimitScreen payload={shown.limit} onLeave={onLeave} onStop={onStop} />
        ) : shown?.failure ? (
          <View style={styles.center}>
            <Text style={styles.line}>{shown.failure}</Text>
            <Button label="Try again" onPress={onRetry} />
            <Button label="Back to projects" look={ButtonLook.Secondary} onPress={onLeave} />
          </View>
        ) : shown ? (
          <View style={styles.center}>
            <OpeningScreen name={shown.name} opening={shown.opening} />
            <Button label="Back to projects" look={ButtonLook.Secondary} onPress={onLeave} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.panel, justifyContent: 'center' },
  center: { alignItems: 'center', gap: space.s4, paddingHorizontal: space.gutter },
  line: { ...type.body, textAlign: 'center' }
});
