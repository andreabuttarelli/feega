import { LoaderCircle } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { color, face, font, leading, space } from '../theme';
import { Button, ButtonLook } from './Button';
import { Spin } from './Spin';
import { Load } from './use-load';

type Props = { state: Load; error: string; empty: boolean; emptyText: string; onRetry: () => void };

const OFFLINE_TEXT = 'No computer connected. Connect one to see this.';

export function ListStates({ state, error, empty, emptyText, onRetry }: Props) {
  const { connected } = useApp();

  if (!connected) {
    return <Text style={styles.note}>{OFFLINE_TEXT}</Text>;
  }

  if (state === Load.Loading && empty) {
    return (
      <View style={styles.box} accessibilityLabel="Loading">
        <Spin>
          <LoaderCircle size={20} color={color.text3} />
        </Spin>
      </View>
    );
  }

  if (state === Load.Failed) {
    return (
      <View style={styles.box}>
        <Text style={styles.note}>{error || 'Could not load this.'}</Text>
        <Button label="Try again" look={ButtonLook.Secondary} onPress={onRetry} />
      </View>
    );
  }

  return empty ? <Text style={styles.note}>{emptyText}</Text> : null;
}

const styles = StyleSheet.create({
  box: { gap: space.s4, paddingVertical: space.s6, alignItems: 'center' },
  note: { color: color.text3, fontFamily: face.body, fontSize: font.body, lineHeight: leading.b, textAlign: 'center', paddingVertical: space.s6 }
});
