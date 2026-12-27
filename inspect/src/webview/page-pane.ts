import { AgentAsk, ToHost, ToView, type HostMessage, type Mode, type ViewMessage } from '../messages';
import type { RunMode } from './ai-state.svelte';
import type { Layout, Views } from './pane-layout';
import { tabsOf } from './pane-layout';
import type { Tab } from './tab-bar';

export const PANE_PARAM = 'pane';

const LIVE_PAGES = 2;

export enum Copy {
  Main = 'main',
  Pane = 'pane'
}

export enum Says {
  Ready = 'feega-pane-ready',
  Focus = 'feega-pane-focus',
  Tab = 'feega-pane-tab',
  Tool = 'feega-pane-tool',
  Seen = 'feega-pane-seen',
  Ask = 'feega-pane-ask',
  Draft = 'feega-pane-draft',
  State = 'feega-pane-state'
}

export type PaneState = { tabs: Tab[]; layout: Layout; used: boolean; mode: Mode; live: string[]; chatPx: number; left: number; floating: boolean };

export type PaneSeen = { context: string | null; panel: boolean };

export type PaneAsk = { text: string; pictures: { name: string; data: string }[]; context: string | null; mode: RunMode };

export type PaneWord = { says: Says.Ready } | { says: Says.Focus } | { says: Says.Tab; tab: Tab } | { says: Says.Tool; mode: Mode } | ({ says: Says.Seen } & PaneSeen) | ({ says: Says.Ask } & PaneAsk) | { says: Says.Draft; text: string };

const OF_THE_USED = new Set<string>([ToHost.Selected, ToHost.Context, ToHost.Where]);
const OF_THE_MAIN = new Set<string>([ToHost.Prefs, ToHost.Seeing]);
const ASKED_OF_THE_USED = new Set<string>([AgentAsk.Screenshot, AgentAsk.Context]);
const HEARD_BY_THE_USED = new Set<string>([ToView.PageCreated, ToView.Pick]);
const HEARD_BY_THE_MAIN = new Set<string>([ToView.Show, ToView.BoardOpen]);

export function framesOf(views: Views, holds: (tab: string) => boolean, lead: string): string[] {
  const pages = tabsOf(views).filter(holds);

  return pages.includes(lead) ? pages.filter((tab) => tab !== lead).slice(0, LIVE_PAGES - 1) : [];
}

export function paneVoice(copy: Copy, post: (message: HostMessage) => void) {
  let silent = copy === Copy.Pane;
  const held = new Map<string, HostMessage>();

  return {
    quiet: (next: boolean) => {
      silent = next;
      if (!next) {
        held.forEach(post);
        held.clear();
      }
    },
    send: (message: HostMessage) => {
      if (OF_THE_MAIN.has(message.kind) && copy === Copy.Pane) {
        return;
      }
      if (silent && OF_THE_USED.has(message.kind)) {
        held.set(message.kind, message);
        return;
      }
      post(message);
    },
    hears: (message: ViewMessage): boolean => {
      if (HEARD_BY_THE_MAIN.has(message.kind)) {
        return copy === Copy.Main;
      }
      if (message.kind === ToView.AgentAsk) {
        return ASKED_OF_THE_USED.has(message.ask) ? !silent : copy === Copy.Main;
      }

      return HEARD_BY_THE_USED.has(message.kind) ? !silent : true;
    }
  };
}

const facts = (message: ViewMessage) => JSON.stringify({ ...message, prefs: undefined });

export const saysTheSame = (last: ViewMessage | null, next: ViewMessage): boolean => last !== null && facts(last) === facts(next);

type LivePage = { id: string; arg: string | null };

export function placeFor(route: string | undefined, live: LivePage[], used: string): string {
  const showing = live.filter((one) => one.arg === route);

  return (showing.find((one) => one.id === used) ?? showing[0])?.id ?? used;
}

export const routeAfter = ({ own, said, heard }: { own: string | null; said: string | undefined; heard: string | undefined }): string | undefined => (own !== null && (said === heard || heard === undefined) ? own : (said ?? own ?? undefined));
