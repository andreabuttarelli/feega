import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { listInset } from '../state/float-bar';
import { color } from '../theme';
import { ChatList } from './ChatList';
import { ConnectButton } from './ConnectButton';
import { FloatingBar } from './FloatingBar';
import { EdgeFade } from './kit/EdgeFade';
import { Edge, useRoom } from './use-room';

type Props = { selected: string | null; onPick: (id: string) => void; ground?: string; edge?: Edge };

export function ChatsHome({ selected, onPick, ground = color.panel, edge = Edge.Screen }: Props) {
  const [query, setQuery] = useState('');
  const room = useRoom(edge);

  return (
    <View style={styles.fill}>
      <ChatList selected={selected} onPick={onPick} query={query} inset={listInset(room)} ground={ground} />
      <EdgeFade />
      <FloatingBar lead={<ConnectButton />} value={query} onChange={setQuery} placeholder="Search chats" ground={ground} edge={edge} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 }
});
