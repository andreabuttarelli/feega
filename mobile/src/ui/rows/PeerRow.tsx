import { ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DETAIL_RULES } from '../../state/detail';
import { peerChatId, peerLookOf } from '../../state/peer-face';
import { speakerOfLook } from '../../state/speaker';
import { ItemKind, PeerKind } from '../../transport/types';
import { color, face, font, leading, space } from '../../theme';
import { AgentFace } from '../AgentFace';
import { SeedFace } from '../SeedFace';
import { chatVoice } from '../use-team';
import { useRow, type RowProps } from './env';

const VERB: Record<PeerKind, string> = { [PeerKind.Message]: 'sent a message', [PeerKind.Reply]: 'replied' };

const AVATAR_PX = 22;

export function PeerRow({ item }: RowProps<ItemKind.Peer>) {
  const { detail, openChat } = useRow();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? DETAIL_RULES[detail].peerOpen;
  const Caret = open ? ChevronDown : ChevronRight;
  const voice = chatVoice(peerChatId(item.from) ?? item.from.slug);
  const look = peerLookOf(item.from, voice);
  const speaker = look ? speakerOfLook(look, item.from.name) : null;

  return (
    <View style={styles.peer}>
      <View style={styles.line}>
        <Pressable style={styles.who} onPress={() => setToggled(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          {speaker ? <AgentFace look={speaker.look} size={AVATAR_PX} /> : <SeedFace seed={item.from.slug} size={AVATAR_PX} />}
          <Text style={styles.label}>{item.from.name} {VERB[item.peer]}</Text>
          <Caret size={13} color={color.text3} />
        </Pressable>
        {item.from.chat !== null && (
          <Pressable style={styles.run} onPress={() => openChat(item.from.chat as string)} accessibilityRole="button" accessibilityLabel="Open run">
            <ArrowUpRight size={14} color={color.accent} />
            <Text style={styles.runText}>Open</Text>
          </Pressable>
        )}
      </View>
      {open && <Text style={styles.text}>“{item.text}”</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  peer: { alignItems: 'center', gap: space.s1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 44, paddingHorizontal: space.s2 },
  label: { color: color.text2, fontFamily: face.body, fontSize: font.small },
  text: { maxWidth: '90%', color: color.text2, fontFamily: face.body, fontSize: font.label, lineHeight: leading.b, textAlign: 'center' },
  run: { flexDirection: 'row', alignItems: 'center', gap: space.s1, minHeight: 44, paddingHorizontal: space.s3 },
  runText: { color: color.accent, fontSize: font.label, fontFamily: face.strong }
});
