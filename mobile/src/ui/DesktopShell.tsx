import { ChevronLeft, Layers, PanelLeft, PanelRight, Plus } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatSide, SHELL_TOKENS, chatWidthFor } from '../../../packages/desktop-ui/src/shell';
import { useApp } from '../app-state';
import { ChatStatus } from '../state/status';
import { ViewTabKind, chatViewsOf } from '../state/view-tabs';
import type { Item, Proposal, Thread } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { useLayout } from './Centered';
import { ChatEditorButton } from './ChatEditorButton';
import { ChatList, ListLook } from './ChatList';
import { useDeck } from './DeckProvider';
import { Mark } from './Mark';
import { ProjectSwitch, SwitchLook } from './ProjectSwitch';
import { ThreadHeader } from './ThreadHeader';
import { NEW_CHAT, ThreadView } from './ThreadView';
import { useOpenChat } from './use-open-chat';
import { ViewStage } from './ViewStage';
import { ViewTabsBar } from './ViewTabsBar';
import { useViewTabs } from './ViewTabsProvider';

enum ChatPane {
  List = 'list',
  Thread = 'thread'
}

const ICON = 18;
const DIVIDER_WIDTH = 12;
const DIVIDER_BAR_WIDTH = 3;
const DIVIDER_BAR_HEIGHT = 36;
const STACK_ICON = 14;
const MARK_SIZE = 20;

type Props = {
  threadId?: string;
  initialTab?: ViewTabKind.Projects | ViewTabKind.Swipes;
};

export function DesktopShell({ threadId, initialTab }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useLayout();
  const { openChat, setOpenChat, transport } = useApp();
  const { waiting } = useDeck();
  const { state, draggedWidth, setDraggedWidth, setChatViews, open, openKind, flip } = useViewTabs();

  const currentChat = threadId ?? openChat;
  const [pane, setPane] = useState<ChatPane>(currentChat ? ChatPane.Thread : ChatPane.List);
  const [thread, setThread] = useState<Thread | null>(null);
  const [status, setStatus] = useState<ChatStatus>(ChatStatus.Idle);
  const [items, setItems] = useState<Item[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const seeded = useRef(false);
  const autoOpened = useRef<string | null>(null);

  useOpenChat(pane === ChatPane.Thread && currentChat && currentChat !== NEW_CHAT ? currentChat : null);

  useEffect(() => {
    if (!threadId) {
      return;
    }

    if (threadId !== NEW_CHAT) {
      setOpenChat(threadId);
    }

    setPane(ChatPane.Thread);
  }, [threadId, setOpenChat]);

  useEffect(() => {
    if (initialTab) {
      seeded.current = true;
      openKind(initialTab);

      return;
    }

    if (seeded.current || state.tabs.length > 0) {
      return;
    }

    seeded.current = true;
    openKind(waiting > 0 ? ViewTabKind.Swipes : ViewTabKind.Projects);
  }, [initialTab, waiting, state.tabs.length, openKind]);

  useEffect(() => {
    void transport.proposals().then(setProposals, () => undefined);
  }, [transport, currentChat]);

  useEffect(() => {
    const views = chatViewsOf(items, proposals, currentChat);
    setChatViews(views);
    if (!currentChat || views.length === 0 || autoOpened.current === currentChat) {
      return;
    }

    autoOpened.current = currentChat;
    if (!initialTab) {
      open(views[0]);
    }
  }, [items, proposals, currentChat, initialTab, setChatViews, open]);

  const chatWidth = chatWidthFor(width - insets.left - insets.right, draggedWidth);
  const dragStart = useRef(chatWidth);
  const sideRef = useRef(state.side);
  sideRef.current = state.side;
  const widthRef = useRef(width);
  widthRef.current = width;
  const chatWidthRef = useRef(chatWidth);
  chatWidthRef.current = chatWidth;

  const divider = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 4,
      onPanResponderGrant: () => {
        dragStart.current = chatWidthRef.current;
      },
      onPanResponderMove: (_event, gesture) => {
        const delta = sideRef.current === ChatSide.Right ? -gesture.dx : gesture.dx;
        setDraggedWidth(chatWidthFor(widthRef.current, dragStart.current + delta));
      }
    })
  ).current;

  const pickChat = useCallback(
    (id: string) => {
      setOpenChat(id);
      setThread(null);
      setItems([]);
      setPane(ChatPane.Thread);
    },
    [setOpenChat]
  );

  const startChat = () => {
    setOpenChat(NEW_CHAT);
    setThread(null);
    setItems([]);
    setPane(ChatPane.Thread);
  };

  const right = state.side === ChatSide.Right;
  const FlipIcon = right ? PanelLeft : PanelRight;
  const flipLabel = right ? 'Move the chat to the left' : 'Move the chat to the right';

  return (
    <View
      style={[
        styles.shell,
        right && styles.shellRight,
        {
          paddingTop: insets.top + SHELL_TOKENS.gap,
          paddingBottom: Math.max(insets.bottom, SHELL_TOKENS.gap),
          paddingLeft: insets.left + SHELL_TOKENS.gap,
          paddingRight: insets.right + SHELL_TOKENS.gap
        }
      ]}
    >
      <View style={[styles.chatColumn, { width: chatWidth }]}>
        <View style={styles.chatHeader}>
          {pane === ChatPane.Thread && currentChat ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel="All chats" onPress={() => setPane(ChatPane.List)} style={({ pressed }) => [styles.headBtn, pressed && styles.headHover]}>
                <ChevronLeft size={ICON} color={SHELL_TOKENS.text2} />
              </Pressable>
              <View style={styles.headTitle}>
                <ThreadHeader id={currentChat} thread={thread} status={status} />
              </View>
            </>
          ) : (
            <>
              <View style={styles.brand}>
                <Mark size={MARK_SIZE} />
              </View>
              <View style={styles.headTitle}>
                <ProjectSwitch look={SwitchLook.Pill} />
              </View>
            </>
          )}

          <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={startChat} style={({ pressed }) => [styles.headBtn, pressed && styles.headHover]}>
            <Plus size={ICON} color={SHELL_TOKENS.text2} />
          </Pressable>

          {pane === ChatPane.Thread && currentChat && currentChat !== NEW_CHAT ? (
            <ChatEditorButton chat={currentChat} project={thread?.project} />
          ) : null}

          {waiting > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${waiting} waiting for you`}
              onPress={() => openKind(ViewTabKind.Swipes)}
              style={[styles.stack, styles.stackOn]}
            >
              <Layers size={STACK_ICON} color="#ffffff" />
              <Text style={styles.stackText}>{waiting}</Text>
            </Pressable>
          ) : null}

          <Pressable accessibilityRole="button" accessibilityLabel={flipLabel} onPress={flip} style={({ pressed }) => [styles.headBtn, pressed && styles.headHover]}>
            <FlipIcon size={ICON} color={SHELL_TOKENS.text2} />
          </Pressable>
        </View>

        <View style={styles.chatBody}>
          {pane === ChatPane.Thread && currentChat ? (
            <ThreadView id={currentChat} onThread={setThread} onStatus={setStatus} onItems={setItems} />
          ) : (
            <ChatList selected={currentChat} onPick={pickChat} look={ListLook.Panel} />
          )}
        </View>
      </View>

      <View style={styles.divider} {...divider.panHandlers} accessibilityRole="adjustable" accessibilityLabel="Resize chat">
        <View style={styles.dividerBar} />
      </View>

      <View style={styles.viewsArea}>
        <ViewTabsBar />
        <ViewStage onPickProject={() => setPane(ChatPane.List)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', backgroundColor: SHELL_TOKENS.bg },
  shellRight: { flexDirection: 'row-reverse' },
  chatColumn: { borderRadius: SHELL_TOKENS.paneRadius, backgroundColor: SHELL_TOKENS.panel, overflow: 'hidden' },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: space.s1, height: SHELL_TOKENS.headHeight, paddingHorizontal: space.s2, backgroundColor: SHELL_TOKENS.panel },
  brand: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headTitle: { flex: 1, minWidth: 0 },
  headBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full },
  headHover: { backgroundColor: SHELL_TOKENS.hover },
  stack: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: space.s3, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.card },
  stackOn: { backgroundColor: SHELL_TOKENS.warm },
  stackText: { color: '#ffffff', fontFamily: face.strong, fontSize: font.small },
  chatBody: { flex: 1, minHeight: 0, backgroundColor: color.panel },
  divider: { width: DIVIDER_WIDTH, alignItems: 'center', justifyContent: 'center' },
  dividerBar: { width: DIVIDER_BAR_WIDTH, height: DIVIDER_BAR_HEIGHT, borderRadius: radius.full, backgroundColor: SHELL_TOKENS.hover },
  viewsArea: { flex: 1, minWidth: 0, gap: SHELL_TOKENS.gap }
});
