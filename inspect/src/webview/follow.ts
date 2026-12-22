import type { AgentPoint } from '../agents/agent-point';
import type { Place } from '../agents/agent-place-kind';

export enum Following {
  Off = 'off',
  Asked = 'asked',
  On = 'on',
  Paused = 'paused',
  Declined = 'declined'
}

export type Seen = { agent: string; point: AgentPoint; place: Place };

export type FollowState = { agent: string | null; mode: Following; last: Record<string, Seen>; news: Place[] };

export type Step = { state: FollowState; go: Seen | null };

export const NOBODY: FollowState = { agent: null, mode: Following.Off, last: {}, news: [] };

const still = (state: FollowState): Step => ({ state, go: null });

const withNews = (news: Place[], place: Place): Place[] => (news.includes(place) ? news : [...news, place]);

export function asked(state: FollowState, agent: string): FollowState {
  return state.mode === Following.Off ? { ...state, agent, mode: Following.Asked } : state;
}

export function pointed(state: FollowState, seen: Seen, here: boolean): Step {
  const next = { ...state, last: { ...state.last, [seen.agent]: seen } };
  if (state.mode === Following.On && state.agent === seen.agent) {
    return { state: next, go: seen };
  }
  if (here) {
    return still(next);
  }

  return still({ ...asked(next, seen.agent), news: withNews(state.news, seen.place) });
}

export function followed(state: FollowState, agent: string): Step {
  return { state: { ...state, agent, mode: Following.On }, go: state.last[agent] ?? null };
}

export const declined = (state: FollowState): FollowState => (state.mode === Following.Asked ? { ...state, mode: Following.Declined } : state);

export const stopped = (state: FollowState): FollowState => (state.agent === null ? state : { ...state, mode: Following.Declined });

export const taken = (state: FollowState): FollowState => (state.mode === Following.On ? { ...state, mode: Following.Paused } : state);

export function ended(state: FollowState, agent: string): FollowState {
  const { [agent]: _, ...last } = state.last;

  return state.agent === agent ? { ...state, agent: null, mode: Following.Off, last } : { ...state, last };
}

export const visited = (state: FollowState, places: Place[]): FollowState => (state.news.some((one) => places.includes(one)) ? { ...state, news: state.news.filter((one) => !places.includes(one)) } : state);
