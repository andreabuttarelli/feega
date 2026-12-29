import { BookOpen, Cpu, Gauge, History, MessageSquare, Plus, ShieldCheck, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Dot, dotOf } from '../state/feego-dot';
import { chipOf } from '../state/models';
import { POLICY_ROWS } from '../state/policy';
import { usedPercent } from '../state/usage';
import { DETAIL_RULES } from '../state/detail';
import type { Speaker } from '../state/speaker';
import type { Choice } from '../state/new-chat';
import { UpgradePhase, type ChatSetup, type Thread } from '../transport/types';
import { color } from '../theme';
import { CommentsSheet } from './CommentsSheet';
import { ContextSheet } from './ContextMeter';
import { FeegoSheet, type FeegoRow } from './FeegoSheet';
import { ModelSheet } from './ModelSheet';
import { PolicySheet } from './PolicySheet';
import { DetailSheet } from './ThreadMenu';
import { VersionsSheet } from './VersionsSheet';
import { usePolicy, useWho } from './use-crew';
import { useDetail } from './use-detail';

const ICON = 20;

enum Page {
  Root = 'root',
  Model = 'model',
  Policy = 'policy',
  Context = 'context',
  Detail = 'detail',
  Versions = 'versions',
  Comments = 'comments'
}

type Props = { thread: string | null; info: Thread | null; target: Choice | null; setup: ChatSetup | null; onAdd: () => void; onPickAgent: () => void; onSwitchAgent: () => void; onClose: () => void; speaker?: Speaker };

export function useFeegoDot(setup: ChatSetup | null): Dot {
  const [policy] = usePolicy();

  return dotOf({ percent: setup?.usage ? usedPercent(setup.usage) : 0, policy, upgrade: setup?.upgrade.phase ?? UpgradePhase.None });
}

export function FeegoMenu({ thread, info, target, setup, onAdd, onPickAgent, onSwitchAgent, onClose, speaker }: Props) {
  const [page, setPage] = useState(Page.Root);
  const [policy, choosePolicy] = usePolicy();
  const [level] = useDetail();
  const { name, label } = useWho(info, target);
  const chip = setup ? chipOf(setup.configs) : { model: null, effort: null };
  const modelText = [chip.model, chip.effort].filter(Boolean).join(' · ');
  const leave = () => setPage(Page.Root);
  const through = (act: () => void) => () => (onClose(), act());

  const rows: FeegoRow[] = [
    { id: 'add', title: 'Add photo or file', note: 'Files, pages, boards, pictures', lead: <Plus size={ICON} color={color.text2} />, onPress: through(onAdd) },
    { id: 'agent', title: name || 'Choose an agent', note: 'Agent', lead: <Users size={ICON} color={color.text2} />, onPress: through(thread === null ? onPickAgent : onSwitchAgent) },
    ...(thread && setup && modelText ? [{ id: 'model', title: 'Model and reasoning', note: modelText, lead: <Cpu size={ICON} color={color.text2} />, onPress: () => setPage(Page.Model) }] : []),
    { id: 'policy', title: 'Permissions', note: POLICY_ROWS.find((row) => row.id === policy)?.name, lead: <ShieldCheck size={ICON} color={color.text2} />, onPress: () => setPage(Page.Policy) },
    ...(setup?.usage ? [{ id: 'context', title: 'Context used', note: `${usedPercent(setup.usage)}% used`, lead: <Gauge size={ICON} color={color.text2} />, onPress: () => setPage(Page.Context) }] : []),
    { id: 'detail', title: 'Chat detail', note: DETAIL_RULES[level].label, lead: <BookOpen size={ICON} color={color.text2} />, onPress: () => setPage(Page.Detail) },
    ...(thread
      ? [
          { id: 'versions', title: 'Versions', note: 'Go back to an earlier state of the project', lead: <History size={ICON} color={color.text2} />, onPress: () => setPage(Page.Versions) },
          { id: 'comments', title: 'Comments', note: 'Read and answer', lead: <MessageSquare size={ICON} color={color.text2} />, onPress: () => setPage(Page.Comments) }
        ]
      : [])
  ];

  if (page === Page.Model && thread && setup) {
    return <ModelSheet thread={thread} setup={setup} agentName={label || name} onClose={leave} />;
  }

  if (page === Page.Policy) {
    return <PolicySheet policy={policy} onChoose={choosePolicy} onClose={leave} />;
  }

  if (page === Page.Context && setup?.usage) {
    return <ContextSheet usage={setup.usage} model={chip.model} onClose={leave} />;
  }

  if (page === Page.Detail) {
    return <DetailSheet chat={thread} onClose={leave} />;
  }

  if (page === Page.Versions && thread) {
    return <VersionsSheet thread={thread} onClose={leave} />;
  }

  if (page === Page.Comments && thread) {
    return <CommentsSheet thread={thread} onClose={leave} />;
  }

  return <FeegoSheet title={speaker?.name} rows={rows} onClose={onClose} />;
}
