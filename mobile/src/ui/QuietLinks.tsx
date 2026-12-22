import { StyleSheet, View } from 'react-native';
import { space } from '../theme';
import { Button, ButtonLook } from './Button';

export type QuietLink = { label: string; onPress: () => void };

export function QuietLinks({ links }: { links: QuietLink[] }) {
  return (
    <View style={styles.row}>
      {links.map((link) => (
        <Button key={link.label} label={link.label} look={ButtonLook.Plain} onPress={link.onPress} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }
});
