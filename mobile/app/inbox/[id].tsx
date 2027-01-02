import { router, useLocalSearchParams } from 'expo-router';
import { ArrowUp, Clock, FileDiff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CardKind as ModelKind, Decision, Step } from '../../../packages/swipe-model/src';
import { Feel, feel } from '../../src/haptics';
import { Column } from '../../src/layout';
import { useBack } from '../../src/nav/use-back';
import { shortYes } from '../../src/swipes/cards';
import { bodyOf, hasPictures, metaOf, titleOf } from '../../src/swipes/inbox-text';
import { TAP, color, face, font, radius, space, type } from '../../src/theme';
import { CardKind } from '../../src/transport/types';
import { AgentFace } from '../../src/ui/AgentFace';
import { useDeck } from '../../src/ui/DeckProvider';
import { TroubleNote } from '../../src/ui/DeckNotices';
import { InboxPictures } from '../../src/ui/InboxPictures';
import { Markdown } from '../../src/ui/Markdown';
import { Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { EmptyState } from '../../src/ui/kit/States';
import { speakerNameOf, useCardSpeaker } from '../../src/ui/use-chat-speaker';

const HEAD_FACE = 28;
const ACTION_ICON = 15;
const QUIET_ICON = 16;
const SEND_SIZE = 32;
const SEND_ICON = 16;
const SEND_SLOP = (TAP - SEND_SIZE) / 2;
const REPLY_HEIGHT = TAP + space.s1;
const PRESSED = 0.8;

export default function InboxMessageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { go } = useBack();
  const { ready, findCard, proposalOf, chatOf, confirmingId, decide, confirm, cancel, neverAgain, seen, say, dismissTrouble } = useDeck();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;

  useEffect(() => () => cancelRef.current(), []);

  const card = id ? findCard(id) : undefined;
  const shownId = card?.id;
  useEffect(() => {
    if (shownId) {
      seen(shownId);
    }
  }, [shownId]);
  const proposal = card ? proposalOf(card.id) : undefined;
  const chat = card ? chatOf(card) : null;
  const speaker = useCardSpeaker(card?.agent ?? '', chat);
  const agentName = card ? speakerNameOf(speaker, card.agent) : '';
  const meta = card ? metaOf(agentName, card, proposal) : '';
  const title = card ? titleOf(card, proposal) : '';
  const body = card ? bodyOf(card, proposal) : '';
  const confirming = card !== undefined && confirmingId === card.id;
  const answers = proposal?.answers ?? [];
  const asks = answers.length > 0;
  const canSend = draft.trim() !== '' && !sending;

  const onYes = () => {
    if (!card) {
      return;
    }

    const step = decide(card.id, Decision.Yes);
    if (step === Step.Moved) {
      feel(Feel.Success);
      go();

      return;
    }

    if (step === Step.NeedsConfirm) {
      feel(Feel.Select);
    }
  };

  const onConfirm = () => {
    if (!card) {
      return;
    }

    if (confirm(card.id) === Step.Moved) {
      feel(Feel.Success);
      go();
    }
  };

  const onLater = () => {
    if (!card) {
      return;
    }

    if (decide(card.id, Decision.Later) === Step.Moved) {
      feel(Feel.Light);
      go();
    }
  };

  const onReject = () => {
    if (!card) {
      return;
    }

    if (decide(card.id, Decision.No) === Step.Moved) {
      feel(Feel.Light);
      go();
    }
  };

  const onNever = () => {
    if (!card) {
      return;
    }

    feel(Feel.Light);
    neverAgain(card.id);
    go();
  };

  const reply = async (text: string) => {
    if (!card || sending) {
      return;
    }

    feel(Feel.Light);
    setSent(false);
    setSending(true);
    const done = await say(card.id, text);
    setSending(false);
    if (!done) {
      return;
    }

    setDraft('');
    setSent(true);
    if (asks) {
      go();
    }
  };

  const onReply = () => {
    if (canSend) {
      void reply(draft);
    }
  };

  const header = card ? (
    <View style={styles.who}>
      <AgentFace look={speaker.look} size={HEAD_FACE} />
      <Text style={styles.whoText} numberOfLines={1}>{meta}</Text>
    </View>
  ) : (
    <Text style={type.title} accessibilityRole="header">Inbox</Text>
  );

  const footer = card ? (
    <View style={styles.col}>
      {confirming ? (
        <View style={styles.confirmBox}>
          <Text style={styles.confirmText}>{card.yesLabel}? This leaves your computer.</Text>
          <View style={styles.actions}>
            <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={cancel} accessibilityRole="button" accessibilityLabel="Not now">
              <Text style={styles.secondaryText}>Not now</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={onConfirm} accessibilityRole="button" accessibilityLabel={card.yesLabel}>
              <Text style={styles.primaryText} numberOfLines={1}>{shortYes(card.kind)}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          {answers.map((answer, at) => (
            <Pressable key={answer} disabled={sending} style={({ pressed }) => [at === 0 ? styles.primary : styles.secondary, (pressed || sending) && styles.pressed]} onPress={() => void reply(answer)} accessibilityRole="button" accessibilityLabel={answer}>
              <Text style={at === 0 ? styles.primaryText : styles.secondaryText} numberOfLines={1}>{answer}</Text>
            </Pressable>
          ))}
          {asks ? null : (
            <Pressable style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={onYes} accessibilityRole="button" accessibilityLabel={card.yesLabel}>
              <Text style={styles.primaryText} numberOfLines={1}>{shortYes(card.kind)}</Text>
            </Pressable>
          )}
          <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={onLater} accessibilityRole="button" accessibilityLabel="Later">
            <Clock size={ACTION_ICON} color={color.bright} />
            <Text style={styles.secondaryText} numberOfLines={1}>Later</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={onReject} accessibilityRole="button" accessibilityLabel={asks ? 'Dismiss' : 'Reject'}>
            <Text style={styles.secondaryText} numberOfLines={1}>{asks ? 'Dismiss' : 'Reject'}</Text>
          </Pressable>
        </View>
      )}
      <View style={styles.reply}>
        <TextInput
          style={styles.replyInput}
          value={draft}
          onChangeText={setDraft}
          placeholder={`Reply to ${agentName}`}
          placeholderTextColor={color.text3}
          returnKeyType="send"
          onSubmitEditing={onReply}
          accessibilityLabel={`Reply to ${agentName}`}
        />
        <Pressable
          hitSlop={SEND_SLOP}
          style={[styles.send, canSend && styles.sendReady]}
          disabled={!canSend}
          onPress={onReply}
          accessibilityRole="button"
          accessibilityLabel="Send reply"
        >
          <ArrowUp size={SEND_ICON} color={canSend ? color.black : color.bright} />
        </Pressable>
      </View>
      <TroubleNote onPress={dismissTrouble} />
      {sending || sent ? <Text style={styles.sentNote} accessibilityLiveRegion="polite">{sending ? 'Sending…' : `Sent to ${agentName}`}</Text> : null}
    </View>
  ) : undefined;

  const openChat = chat ? [
    <Pressable key="chat" style={styles.quietAction} onPress={() => router.push(`/thread/${chat}`)} accessibilityRole="button" accessibilityLabel="Open chat">
      <Text style={styles.openChat}>Open chat</Text>
    </Pressable>
  ] : [];

  return (
    <Screen lead={Lead.Back} center={header} actions={openChat} body={Body.Scroll} column={Column.Form} footer={footer}>
      <View style={[styles.col, styles.content]}>
        {!ready ? (
          <ActivityIndicator color={color.text3} style={styles.loading} />
        ) : !card ? (
          <EmptyState title="This request is gone" note="It was already decided." />
        ) : (
          <>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            {body !== '' ? <Markdown source={body} /> : null}
            {card.preview.kind === ModelKind.ContentChange && card.preview.fields.length > 0 ? (
              <View style={styles.fields}>
                {card.preview.fields.map((field, index) => (
                  <View key={`${field.label}-${index}`} style={styles.field}>
                    {field.label !== '' ? <Text style={styles.fieldLabel}>{field.label}</Text> : null}
                    <Text style={styles.fieldBefore}>{field.before}</Text>
                    <Text style={styles.fieldAfter}>{field.after}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {proposal && hasPictures(proposal) ? <InboxPictures proposal={proposal} title={title} /> : null}
            <View style={styles.quietRow}>
              {proposal?.kind === CardKind.Run ? (
                <Pressable style={styles.quietAction} onPress={() => router.push({ pathname: '/run/[id]', params: { id: proposal.id } })} accessibilityRole="button" accessibilityLabel="See changed files">
                  <FileDiff size={QUIET_ICON} color={color.text2} />
                  <Text style={styles.openChat}>See changed files</Text>
                </Pressable>
              ) : null}
              {asks ? null : (
                <Pressable style={styles.quietAction} onPress={onNever} accessibilityRole="button" accessibilityLabel="Don't suggest again">
                  <Text style={styles.never}>Don't suggest again</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  col: { width: '100%', maxWidth: Column.Form, alignSelf: 'center', gap: space.s3 },
  content: { gap: space.s4 },
  loading: { marginTop: space.s12 },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minWidth: 0 },
  whoText: { ...type.label, fontFamily: face.body, color: color.text2, flex: 1 },
  title: { ...type.title, color: color.bright },
  fields: { gap: space.s3, padding: space.s4, borderRadius: radius.lg, backgroundColor: color.card },
  field: { gap: space.s1 },
  fieldLabel: { ...type.small, fontFamily: face.strong, color: color.text3 },
  fieldBefore: { ...type.body, color: color.text3, textDecorationLine: 'line-through' },
  fieldAfter: { ...type.body, fontFamily: face.strong, color: color.bright },
  quietRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s4, paddingTop: space.s2 },
  quietAction: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: TAP },
  openChat: { ...type.label, color: color.bright },
  sentNote: { ...type.small, color: color.text2 },
  never: { ...type.small, color: color.text3 },
  confirmBox: { gap: space.s2 },
  confirmText: { ...type.small, color: color.bright, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  primary: {
    flexGrow: 1,
    maxWidth: '100%',
    minHeight: TAP,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.s3,
    borderRadius: radius.full,
    backgroundColor: color.bright
  },
  primaryText: { ...type.label, color: color.black },
  secondary: {
    flexGrow: 1,
    maxWidth: '100%',
    minHeight: TAP,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s1,
    paddingHorizontal: space.s3,
    borderRadius: radius.full,
    backgroundColor: color.tile
  },
  secondaryText: { ...type.label, color: color.bright },
  pressed: { opacity: PRESSED },
  reply: {
    minHeight: REPLY_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    paddingLeft: space.s4,
    paddingRight: space.s2,
    borderRadius: radius.lg,
    backgroundColor: color.tile
  },
  replyInput: {
    flex: 1,
    minWidth: 0,
    minHeight: TAP,
    color: color.bright,
    fontFamily: face.body,
    fontSize: font.body,
    outlineStyle: 'none' as 'solid'
  },
  send: {
    width: SEND_SIZE,
    height: SEND_SIZE,
    borderRadius: radius.full,
    backgroundColor: color.lineStrong,
    alignItems: 'center',
    justifyContent: 'center'
  },
  sendReady: { backgroundColor: color.bright }
});
