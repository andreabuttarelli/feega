import { useCallback, useEffect, useState } from 'react';
import { POLICY_DEFAULT, policyOf, type Policy } from '../state/policy';
import { useTransport } from '../transport/context';
import type { Choice } from '../state/new-chat';
import { UpgradePhase, type AgentState, type ChatSetup, type Roster, type Thread } from '../transport/types';

const NO_ROSTER: Roster = { team: [], providers: [] };

const NO_SETUP: ChatSetup = { provider: '', configs: [], modes: [], mode: null, upgrade: { phase: UpgradePhase.None }, usage: null };

export function useRoster(): { roster: Roster; ready: boolean; failed: string | null; change: (slug: string, state: AgentState) => void } {
  const transport = useTransport();
  const [roster, setRoster] = useState<Roster>(NO_ROSTER);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    transport.roster().then(
      (found) => (setRoster(found), setReady(true)),
      (error) => (setFailed(String(error.message ?? error)), setReady(true))
    );
  }, [transport]);

  const change = useCallback(
    (slug: string, state: AgentState) => {
      setRoster((current) => ({ ...current, team: current.team.map((agent) => (agent.slug === slug ? { ...agent, state } : agent)) }));
      transport.setAgentState(slug, state).then(() => transport.roster().then(setRoster), (error) => setFailed(String(error.message ?? error)));
    },
    [transport]
  );

  return { roster, ready, failed, change };
}

export function usePolicy(): [Policy, (next: Policy) => void] {
  const transport = useTransport();
  const [policy, setPolicy] = useState<Policy>(POLICY_DEFAULT);

  useEffect(() => transport.policy((value) => setPolicy(policyOf(value))), [transport]);

  const choose = useCallback(
    (next: Policy) => {
      setPolicy(next);
      transport.setPolicy(next);
    },
    [transport]
  );

  return [policy, choose];
}

export function useSetup(threadId: string | null): ChatSetup | null {
  const transport = useTransport();
  const [setup, setSetup] = useState<ChatSetup | null>(null);

  useEffect(() => {
    setSetup(null);
    if (threadId === null) {
      return;
    }

    return transport.setup(threadId, (change) => setSetup((current) => ({ ...NO_SETUP, ...current, ...change })));
  }, [transport, threadId]);

  return setup;
}

export function useThreads(): Thread[] {
  const transport = useTransport();
  const [threads, setThreads] = useState<Thread[]>([]);

  useEffect(() => {
    transport.listThreads().then(setThreads, () => setThreads([]));
  }, [transport]);

  return threads;
}

export type Who = { name: string; seed: string; label: string };

export function useWho(info: Thread | null, target: Choice | null): Who {
  const { roster } = useRoster();
  const team = roster.team.find((agent) => agent.slug === (info?.slug ?? target?.target.slug));
  const provider = roster.providers.find((each) => each.id === (info?.agent ?? target?.target.provider));

  return { name: team?.name ?? target?.name ?? provider?.label ?? info?.agent ?? '', seed: team?.slug ?? target?.seed ?? info?.agent ?? '', label: provider?.label ?? '' };
}
