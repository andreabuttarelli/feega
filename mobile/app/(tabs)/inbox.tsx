import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { DeckCard } from '../../../packages/swipe-model/src';
import { ageOf } from '../../src/age';
import { useApp } from '../../src/app-state';
import { Column, Nav } from '../../src/layout';
import { metaOf, previewOf, titleOf } from '../../src/swipes/inbox-text';
import { TAP, color, face, radius, space, type } from '../../src/theme';
import type { Proposal } from '../../src/transport/types';
import { AgentFace } from '../../src/ui/AgentFace';
import { Centered, useLayout } from '../../src/ui/Centered';
import { TroubleNote, UndoPill } from '../../src/ui/DeckNotices';
import { useDeck } from '../../src/ui/DeckProvider';
import { NoticeButton } from '../../src/ui/NoticeButton';
import { Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { EmptyState } from '../../src/ui/kit/States';
import { speakerNameOf, useCardSpeaker } from '../../src/ui/use-chat-speaker';

const FACE_SIZE = 36;
const DOT_SIZE = 8;
const PRESSED = 0.75;
const LIST_BOTTOM = TAP + space.s8;

function InboxItem({ card, proposal, chat, onPress }: { card: DeckCard; proposal: Proposal | undefined; chat: string | null; onPress: () => void }) {
  const speaker = useCardSpeaker(card.agent, chat);
  const name = speakerNameOf(speaker, card.agent);
  const meta = metaOf(name, card, proposal);
  const title = titleOf(card, proposal);
  const preview = previewOf(card, proposal);
  const when = card.at > 0 ? ageOf(card.at, Date.now()) : '';

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[meta, title, preview].filter(Boolean).join('. ')}
    >
      <View style={styles.face}>
        <AgentFace look={speaker.look} size={FACE_SIZE} />
      </View>
      <View style={styles.body}>
        <View style={styles.top}>
          <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
          {when !== '' ? <Text style={styles.time}>{when}</Text> : null}
        </View>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <View style={styles.bottom}>
          <Text style={styles.preview} numberOfLines={1}>{preview}</Text>
          <View style={styles.dot} />
        </View>
      </View>
    </Pressable>
  );
}

export default function InboxScreen() {
  const { connected } = useApp();
  const { nav } = useLayout();
  const { bottom } = useSafeAreaInsets();
  const { items, proposalOf, chatOf, dismissTrouble } = useDeck();

  const header = <Text style={type.title} accessibilityRole="header">Inbox</Text>;

  return (
    <Screen
      lead={nav === Nav.Sidebar ? Lead.None : Lead.Back}
      center={header}
      actions={[<NoticeButton key="notify" />]}
      body={Body.Fixed}
      column={Column.List}
    >
      <Centered width={Column.List} style={styles.fill}>
        {items.length === 0 ? (
          <View style={styles.empty}>
            <EmptyState
              title="Nothing waiting for you"
              note="Requests from your agents show up here."
              action={connected ? undefined : { label: 'Get started', onPress: () => router.push('/connect') }}
            />
          </View>
        ) : (
          <FlatList
            style={styles.fill}
            data={items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[styles.list, { paddingBottom: Math.max(bottom, space.s4) + LIST_BOTTOM }]}
            renderItem={({ item }) => (
              <InboxItem
                card={item}
                proposal={proposalOf(item.id)}
                chat={chatOf(item)}
                onPress={() => router.push({ pathname: '/inbox/[id]', params: { id: item.id } })}
              />
            )}
          />
        )}
      </Centered>
      <View pointerEvents="box-none" style={[styles.notices, { paddingBottom: Math.max(bottom, space.s4) }]}>
        <TroubleNote onPress={dismissTrouble} />
        <UndoPill />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { flex: 1, paddingHorizontal: space.gutter },
  list: { paddingHorizontal: space.gutter, paddingTop: space.s1, flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s3, minHeight: TAP, paddingVertical: space.s3 },
  pressed: { opacity: PRESSED },
  face: { paddingTop: space.s1 },
  body: { flex: 1, minWidth: 0, gap: space.s1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s2 },
  meta: { ...type.small, color: color.text2, flex: 1 },
  time: { ...type.small, color: color.text3 },
  title: { ...type.body, fontFamily: face.strong, color: color.bright },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  preview: { ...type.small, color: color.text2, flex: 1 },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: radius.full, backgroundColor: color.accent },
  notices: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.gutter, gap: space.s2 }
});
