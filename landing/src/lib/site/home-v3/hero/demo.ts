import { ItemKind, type Item } from '../../../../../../inspect/src/host/ai/transcript';
import { ToolStatus } from '../../../../../../inspect/src/host/ai/agent-session';
import { Size } from '../../../../../../inspect/src/webview/sizes';
import type { AgentDef } from '../../../../../../inspect/src/agents/agent-def';
import { Channel, type Frame } from './timeline';

export const ISSUE = 'button hard to find';
export const SITE_BEFORE = '/site/hero-demo';

const DONE = 0.5;
const SHOWN = 0.5;

export const AGENT: AgentDef = { slug: 'claude', name: 'Claude', role: 'designer', provider: 'claude', instructions: '' };

export const DESKTOP = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844 };
const GAP = 90;

export type DemoFrame = { key: string; route: string; size: Size; dynamic: boolean; target: string; x: number; y: number; width: number; height: number; pageHeight: number };

const desktopFrame: DemoFrame = { key: 'desktop', route: '/', size: Size.Desktop, dynamic: false, target: '/index.html', x: 0, y: 0, ...DESKTOP, pageHeight: DESKTOP.height };
const phoneFrame: DemoFrame = { key: 'phone', route: '/', size: Size.Phone, dynamic: false, target: '/index.html', x: DESKTOP.width + GAP, y: 0, ...PHONE, pageHeight: PHONE.height };

export const FRAMES_WIDE: DemoFrame[] = [desktopFrame, phoneFrame];

export const boundsOf = (frames: DemoFrame[]) => {
  const right = Math.max(...frames.map((f) => f.x + f.width));

  return { x: 0, y: 0, width: right, height: DESKTOP.height };
};

const tool = (id: string, title: string, kind: string, status: ToolStatus): Item => ({ kind: ItemKind.Tool, tool: { id, title, kind, status, diffs: [] } });

const statusOf = (finished: number): ToolStatus => (finished >= DONE ? ToolStatus.Done : ToolStatus.Running);

export const itemsAt = (frame: Frame): Item[] => {
  const items: Item[] = [];

  if (frame[Channel.Ask] >= SHOWN) {
    items.push({ kind: ItemKind.User, text: ISSUE, context: null });
  }

  const steps: [Channel, Channel, string, string, string][] = [
    [Channel.ToolA, Channel.DoneA, 'a', 'Read Hero.svelte', 'read'],
    [Channel.ToolB, Channel.DoneB, 'b', 'Edit button style', 'edit'],
    [Channel.ToolC, Channel.DoneC, 'c', 'Edit phone layout', 'edit']
  ];

  for (const [started, finished, id, title, kind] of steps) {
    if (frame[started] >= SHOWN) {
      items.push(tool(id, title, kind, statusOf(frame[finished])));
    }
  }

  if (frame[Channel.Reply] >= SHOWN) {
    items.push({ kind: ItemKind.Agent, text: 'Done. The start button is now solid blue in the desktop and phone frames.' });
  }

  return items;
};

export const isWorking = (frame: Frame): boolean => frame[Channel.Ask] >= SHOWN && frame[Channel.Reply] < SHOWN;

