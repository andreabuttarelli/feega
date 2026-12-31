import { ChipIcon, type ChipView } from './ai-chip';
import { pageNameOf } from './phone';
import { doingOf } from '../host/governance/action-class';

export const PHONE_ASK_LINE = 'what do you want to change?';
export const PHONE_ERROR_LINE = 'Your agent stopped before answering';
export const PHONE_RETRY = 'try again';
export const PHONE_ALLOW = 'allow';
export const PHONE_DENY = 'not now';
export const PHONE_SEE_CHANGE = 'see the change';
export const PHONE_SEE_IT = 'see it';
export const PHONE_UNDO = 'undo';
export const PHONE_ADD_PICTURE = 'add a picture';
export const PHONE_ADD_LABEL = 'add to your message';
export const PHONE_SPEAK = 'speak';
export const PHONE_ADVANCED = 'advanced';

const PAGE_NAME = 'Page';
const PAGE_FILE = '+page';
const HOME = 'home';
const PAGE_ASKS = ['make the button easier to notice', 'write a better headline', 'add a contact section'];

const LABELS: Partial<Record<ChipIcon, string>> = {
  [ChipIcon.Heading]: 'heading',
  [ChipIcon.Text]: 'text',
  [ChipIcon.Button]: 'button',
  [ChipIcon.Link]: 'link',
  [ChipIcon.Image]: 'image',
  [ChipIcon.List]: 'list'
};

const ASKS: Record<ChipIcon, string[]> = {
  [ChipIcon.Heading]: ['make it shorter', 'write it again, friendlier', 'make it bigger'],
  [ChipIcon.Text]: ['make it shorter', 'make it friendlier', 'fix the spelling'],
  [ChipIcon.Button]: ['make it easier to notice', 'change its words', 'make it round'],
  [ChipIcon.Link]: ['change its words', 'make it easier to see'],
  [ChipIcon.Image]: ['make it smaller', 'round the corners'],
  [ChipIcon.List]: ['add one more item', 'make it tighter'],
  [ChipIcon.Box]: ['give it more space', 'make it stand out'],
  [ChipIcon.Many]: ['line them up', 'give them the same space']
};

export const phoneChipLabel = (view: ChipView) => {
  if (view.name === PAGE_NAME) {
    return pageNameOf(view.place);
  }

  return view.icon === ChipIcon.Many ? view.name : (LABELS[view.icon] ?? view.name.toLowerCase());
};

export const phoneAsks = (view: ChipView | null) => (view === null || view.name === PAGE_NAME ? PAGE_ASKS : ASKS[view.icon]);

export const phoneFileName = (path: string) => {
  const parts = path.split('/');
  const file = parts.at(-1)!.replace(/\.[^.]+$/, '');
  if (file !== PAGE_FILE) {
    return file.replace(/^\+/, '');
  }
  const folder = parts.slice(parts.indexOf('routes') + 1, -1).join(' / ');

  return folder || HOME;
};

export const phonePermissionLine = (diffs: { path: string }[], name?: string) => {
  const who = name && name !== 'Feego' && name !== 'Designer' ? name : 'Your agent';

  return diffs.length === 0 ? `${who} needs your ok` : `${who} wants to change ${phoneFileName(diffs[0].path)}`;
};

const lowered = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

type AskedTool = { title: string; command?: string; paths?: string[]; diffs: { path: string }[] };

export const askedAction = (tool: AskedTool): { title: string; quiet: string } => {
  if (tool.diffs.length > 0) {
    const names = tool.diffs.map((diff) => diff.path.split("/").at(-1));
    const title = names.length === 1 ? `change ${names[0]}` : `change ${names.length} files`;

    return { title, quiet: tool.diffs.map((diff) => diff.path).join(', ') };
  }
  const title = doingOf(tool.title)?.toLowerCase() ?? lowered(tool.title);
  const quiet = tool.command ?? tool.paths?.join(', ') ?? '';

  return { title, quiet: quiet === title ? '' : quiet };
};

const STANDING = /always/i;

export const splitOptions = <T extends { name: string; allows: boolean }>(options: T[]) => ({
  allow: options.find((option) => option.allows && !STANDING.test(option.name)),
  standing: options.find((option) => option.allows && STANDING.test(option.name)),
  deny: options.find((option) => !option.allows)
});

const SHOWN_FILE = /\.(svelte|tsx|jsx|vue|html|css)$/;

export const phoneCanSee = (paths: string[]) => paths.some((path) => SHOWN_FILE.test(path));

export const phoneChangeLine = (paths: string[]) => {
  if (paths.length === 1 && phoneCanSee(paths)) {
    return `${phoneFileName(paths[0])} changed`;
  }

  return `${paths.length} ${paths.length === 1 ? 'file' : 'files'} changed`;
};
