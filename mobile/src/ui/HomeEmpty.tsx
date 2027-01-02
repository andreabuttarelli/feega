import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../app-state';
import { Home } from '../projects';
import { usePlanState } from '../start/use-plan-state';
import { CloudHome, NoChatsAction, noChats } from '../state/no-chats';
import { PlanState } from '../state/plan-state';
import { color, space, type } from '../theme';
import { Button } from './Button';
import { FeegoFace } from './FeegoFace';
import { useProjects } from './use-projects';
import { WhereSheet } from './WhereSheet';

const FACE = 72;

export function HomeEmpty() {
  const { linked, computer, reconnect } = useApp();
  const paid = usePlanState() === PlanState.On;
  const inCloud = useProjects().some((project) => project.where === Home.Cloud);
  const cloud = !paid ? CloudHome.Off : inCloud ? CloudHome.Ready : CloudHome.Empty;
  const { note, action } = noChats({ connected: linked.length > 0, online: linked.some((link) => link.online), cloud, computer });
  const [choosing, setChoosing] = useState(false);

  const ACTIONS: Record<NoChatsAction, { label: string; run: () => void }> = {
    [NoChatsAction.ConnectComputer]: { label: 'Choose where Feega runs', run: () => setChoosing(true) },
    [NoChatsAction.StartChat]: { label: 'New chat', run: () => router.push('/thread/new') },
    [NoChatsAction.OpenProject]: { label: 'Open a project', run: () => router.push('/projects') },
    [NoChatsAction.TryAgain]: { label: 'Try again', run: reconnect }
  };

  return (
    <View style={styles.empty}>
      <FeegoFace size={FACE} />
      <Text style={styles.note}>{note}</Text>
      <Button label={ACTIONS[action].label} onPress={ACTIONS[action].run} />
      {choosing && <WhereSheet onClose={() => setChoosing(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s4, paddingHorizontal: space.s8, paddingVertical: space.s12 },
  note: { ...type.body, color: color.text2, textAlign: 'center' }
});
