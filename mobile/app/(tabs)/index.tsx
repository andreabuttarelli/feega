import { router } from 'expo-router';
import { SquarePen } from 'lucide-react-native';
import { Column } from '../../src/layout';
import { color } from '../../src/theme';
import { AccountPill } from '../../src/ui/AccountPill';
import { ChatList } from '../../src/ui/ChatList';
import { Centered } from '../../src/ui/Centered';
import { HeaderAction, Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { ProjectSwitch } from '../../src/ui/ProjectSwitch';

const ICON = 22;

export default function Chats() {
  const actions = [
    <HeaderAction key="new" label="New chat" onPress={() => router.push('/thread/new')}>
      <SquarePen size={ICON} color={color.text} />
    </HeaderAction>,
    <AccountPill key="account" />
  ];

  return (
    <Screen title="chats" lead={Lead.None} actions={actions} body={Body.Fixed}>
      <Centered width={Column.List}>
        <ChatList selected={null} onPick={(id) => router.push(`/thread/${id}`)} header={<ProjectSwitch />} />
      </Centered>
    </Screen>
  );
}
