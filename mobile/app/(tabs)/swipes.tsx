import { Clock } from 'lucide-react-native';
import { useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useApp } from '../../src/app-state';
import { Decision } from '../../../packages/swipe-model/src';
import { ShellLayout } from '../../src/layout';
import { ViewTabKind } from '../../src/state/view-tabs';
import { color } from '../../src/theme';
import { AccountPill } from '../../src/ui/AccountPill';
import { useLayout } from '../../src/ui/Centered';
import { DeckView } from '../../src/ui/DeckView';
import { DesktopShell } from '../../src/ui/DesktopShell';
import { useDeck } from '../../src/ui/DeckProvider';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { EmptyState } from '../../src/ui/kit/States';
import type { CardHandle } from '../../src/ui/SwipeCard';

const ICON = 22;
const MIN_TO_DEFER = 2;

export default function Swipes() {
  const { mode } = useLayout();
  const { connected } = useApp();
  const deck = useDeck();
  const card = useRef<CardHandle>(null);
  const { top, behind } = deck;
  const visit = useRef(deck.visit);
  visit.current = deck.visit;
  useFocusEffect(useCallback(() => () => visit.current(), []));

  if (mode === ShellLayout.Desktop) {
    return <DesktopShell initialTab={ViewTabKind.Swipes} />;
  }

  const actions = [
    <HeaderAction key="later" label="Later" onPress={() => card.current?.fling(Decision.Later)}>
      <Clock size={ICON} color={behind.length < MIN_TO_DEFER - 1 ? color.text3 : color.text} />
    </HeaderAction>
  ];

  const empty = (
    <EmptyState
      title="Nothing new right now"
      note="Proposals and agent runs waiting for your review show up here."
      action={connected ? undefined : { label: 'Get started', onPress: () => router.push('/connect') }}
    />
  );

  return (
    <Screen lead={Lead.Back} actions={top ? [...actions, <AccountPill key="account" />] : [<AccountPill key="account" />]} body={Body.Fixed}>
      <DeckView card={card} empty={empty} />
    </Screen>
  );
}
