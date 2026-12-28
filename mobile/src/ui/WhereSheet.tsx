import { Cloud, Laptop } from 'lucide-react-native';
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { useCloud } from '../start/use-cloud';
import { color, face, font, space } from '../theme';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';

const ICON = 20;

type Props = { onClose: () => void };

export function WhereSheet({ onClose }: Props) {
  const cloud = useCloud();

  return (
    <Sheet title="Where should it run?" onClose={onClose}>
      <Text style={styles.note}>Nothing is running yet. Your message stays here.</Text>
      <SheetRow title="Use your device" note="Connect your computer" lead={<Laptop size={ICON} color={color.text2} />} chevron onPress={() => (onClose(), router.push('/connect'))} />
      <SheetRow title="Start in Cloud" note="Feega Cloud runs it for you" lead={<Cloud size={ICON} color={color.text2} />} chevron disabled={cloud.busy} onPress={cloud.go} />
      {cloud.note ? <Text style={styles.note}>{cloud.note}</Text> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { color: color.text2, fontFamily: face.body, fontSize: font.body, paddingBottom: space.s2 }
});
