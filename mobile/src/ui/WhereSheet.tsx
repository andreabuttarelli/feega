import { Cloud, Laptop } from 'lucide-react-native';
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { useCloud } from '../start/use-cloud';
import { color, space, type } from '../theme';
import { Sheet } from './Sheet';
import { SheetRow } from './SheetRow';

const ICON = 20;

export enum Message {
  Waiting = 'waiting',
  None = 'none'
}

const NOTE: Record<Message, string> = {
  [Message.Waiting]: 'Your message stays here while you set this up.',
  [Message.None]: 'Pick one. You can change it later.'
};

type Props = { message?: Message; onCloud?: () => void; onClose: () => void };

export function WhereSheet({ message = Message.None, onCloud, onClose }: Props) {
  const cloud = useCloud();
  const openCloud = () => {
    onClose();
    if (onCloud) {
      onCloud();

      return;
    }

    cloud.go();
  };

  return (
    <Sheet title="Where should it work?" onClose={onClose}>
      <Text style={styles.note}>{NOTE[message]}</Text>
      <SheetRow title="On your computer" note="Connect it to this phone" lead={<Laptop size={ICON} color={color.text2} />} chevron onPress={() => (onClose(), router.push('/connect'))} />
      <SheetRow title="In Feega Cloud" note="Works even with your computer off" lead={<Cloud size={ICON} color={color.text2} />} chevron onPress={openCloud} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  note: { ...type.body, color: color.text2, paddingBottom: space.s2 }
});
