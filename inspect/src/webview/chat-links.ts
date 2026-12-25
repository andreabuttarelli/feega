import { boardOf, noteCount, openBoard, openData } from './boards-state.svelte';
import { goPage } from './work-tabs.svelte';
import { RefType, type RefFact } from '../git-ref';

export enum ChatLink {
  Table = 'table',
  View = 'view',
  Board = 'board',
  Page = 'page',
  Element = 'element'
}

type Target = { label: string; id: string; item: string | undefined };

type LinkSpec = { icon: string; detail: (target: Target) => string; open: (id: string, item: string | undefined) => void };

const svg = (paths: string): string => `<svg class="file-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const boardDetail = ({ id }: Target): string => {
  const board = boardOf(id);
  const notes = board ? noteCount(board) : 0;

  return `${notes} ${notes === 1 ? 'note' : 'notes'}`;
};

const ELEMENT_ID = /^([\w-]+)\/([\w-]+)$/;

const LINKS: Record<ChatLink, LinkSpec> = {
  [ChatLink.Table]: { icon: svg('<path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>'), detail: () => '', open: (id) => openData('table', id) },
  [ChatLink.View]: { icon: svg('<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'), detail: () => '', open: (id) => openData('view', id) },
  [ChatLink.Board]: { icon: svg('<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>'), detail: boardDetail, open: (id) => openBoard(id) },
  [ChatLink.Page]: { icon: svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>'), detail: () => '', open: (id) => goPage(`/${id}`) },
  [ChatLink.Element]: { icon: svg('<path d="M14 4.1 12 6"/><path d="m5.1 8-2.9-.8"/><path d="m6 12-1.9 2"/><path d="M7.2 2.2 8 5.1"/><path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/>'), detail: () => '', open: (id, item) => openBoard(id, item ?? null) }
};

export const CHAT_LINK = /\[([^\]]+)\]\(feega:(\w+)\/([\w/-]+)\)/g;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const escaped = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c]);

const parsed = (kind: string, path: string): Target | null => {
  if (!(kind in LINKS)) {
    return null;
  }
  const element = ELEMENT_ID.exec(path);

  return kind === ChatLink.Element && element ? { label: '', id: element[1], item: element[2] } : { label: '', id: path, item: undefined };
};

export function linkChip(label: string, kind: string, path: string): string | null {
  const target = parsed(kind, path);
  if (!target) {
    return null;
  }
  const spec = LINKS[kind as ChatLink];
  const detail = spec.detail(target);

  return `<button type="button" class="link-chip" data-kind="${kind}" data-id="${escaped(target.id)}"${target.item === undefined ? '' : ` data-item="${escaped(target.item)}"`} title="Open ${escaped(label)}">${spec.icon}<span class="name">${escaped(label)}</span>${detail ? `<span class="lines">· ${detail}</span>` : ''}</button>`;
}

export function openLink(kind: string, id: string, item: string | undefined) {
  LINKS[kind as ChatLink]?.open(id, item);
}

const REF_ICONS: Record<RefType, string> = {
  [RefType.Pull]: svg('<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" x2="6" y1="9" y2="21"/>'),
  [RefType.Issue]: svg('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>'),
  [RefType.Branch]: svg('<line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>'),
  [RefType.Worktree]: svg('<path d="M9 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v5"/><circle cx="13" cy="12" r="2"/><circle cx="20" cy="19" r="2"/><path d="M18 19a5 5 0 0 1-5-5v8"/>'),
  [RefType.Commit]: svg('<circle cx="12" cy="12" r="3"/><line x1="3" x2="9" y1="12" y2="12"/><line x1="15" x2="21" y1="12" y2="12"/>')
};

const REF_NOUNS: Record<RefType, string> = {
  [RefType.Pull]: 'Pull request',
  [RefType.Issue]: 'Issue',
  [RefType.Branch]: 'Branch',
  [RefType.Worktree]: 'Worktree',
  [RefType.Commit]: 'Commit'
};

export const refChip = (token: string, fact: RefFact): string =>
  `<button type="button" class="link-chip ref-chip" data-ref="${escaped(token)}" data-type="${fact.type}" title="${escaped(fact.title ?? `${REF_NOUNS[fact.type]} ${token}`)}">${REF_ICONS[fact.type]}<span class="name">${escaped(token)}</span></button>`;
