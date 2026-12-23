import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Column } from '../layout';
import { color, space, type } from '../theme';
import { Button } from './Button';
import { Centered } from './Centered';
import { Lead } from './kit/Header';
import { Screen } from './kit/Screen';

export function PurchaseDone() {
  const open = () => (router.replace('/projects'), true);

  return (
    <Screen title="you're in" lead={Lead.Back} onBack={open} footer={<Button label="Open a project" onPress={open} />}>
      <Centered width={Column.Form} style={styles.column}>
        <Text style={styles.line}>Your agents now work in the cloud. Open a project or connect one.</Text>
      </Centered>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { flex: 0, gap: space.s4 },
  line: { ...type.body, color: color.text2 }
});
