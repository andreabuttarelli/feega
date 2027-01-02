import { CardKind, KIND_RULES, Risk, type Brief, type DeckCard } from '../../../packages/swipe-model/src';

export enum InboxAct {
  Yes = 'yes',
  No = 'no',
  Later = 'later',
  Seen = 'seen',
  Reply = 'reply',
  Talk = 'talk',
  Undo = 'undo',
  Never = 'never'
}

export enum UndoStep {
  None = 'none',
  Ready = 'ready',
  Running = 'running',
  Failed = 'failed'
}

export type InboxAsk = { act: InboxAct; id: string; text?: string };

export type InboxMarks = { at: number; seen: boolean; later: boolean; busy: boolean; failure: string | null; replies: number; tries: number };

export type InboxItem = InboxMarks & {
  id: string;
  agent: string;
  chat: string | null;
  title: string;
  body: string;
  yes: string;
  answers: string[];
  sure: boolean;
  undoes: InboxAct[];
};

const BODY_MAX = 6000;
const FIELD_MAX = 600;
const QUOTED_LINE = /^/gm;

const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text);

const quoted = (text: string): string => cut(text, FIELD_MAX).replace(QUOTED_LINE, '> ');

const joined = (parts: (string | false | undefined)[]): string => parts.filter(Boolean).join('\n\n');

const listed = (rows: string[]): string => rows.map((row) => `- ${row}`).join('\n');

const briefText = (brief: Brief): string => joined([brief.asks, `**If you say yes:** ${brief.onYes}`, brief.consequences, brief.details]);

const isNews = (text: string, card: DeckCard): boolean => text.trim().toLowerCase() !== card.title.trim().toLowerCase();

const filesText = (count: number): string => `${count} ${count === 1 ? 'file' : 'files'} changed.`;

export function bodyOf(card: DeckCard): string {
  const preview = card.preview;
  const together = card.members.length > 1 && `${card.members.length} similar requests are in this message.`;
  const why = card.why && `${card.why}.`;

  switch (preview.kind) {
    case CardKind.PageChange:
      return joined([preview.brief ? briefText(preview.brief) : (preview.sees ?? why), together]);
    case CardKind.ContentChange:
      return joined([preview.brief ? briefText(preview.brief) : why, ...preview.fields.map((field) => joined([`**${field.label}**`, field.before && `Now:\n${quoted(field.before)}`, field.after ? `New:\n${quoted(field.after)}` : 'It goes away.'])), together]);
    case CardKind.AgentWork:
      return joined([isNews(preview.summary, card) && preview.summary, filesText(preview.files), preview.pages.length > 0 && `**Pages:** ${preview.pages.join(', ')}`, together]);
    case CardKind.Problem:
      return joined([isNews(preview.broke, card) && preview.broke, preview.fix && `**How to fix it:** ${preview.fix}`, preview.route && `**Page:** ${preview.route}`, why, together]);
    case CardKind.Offer:
      return preview.body ?? joined([isNews(preview.summary, card) && preview.summary, listed(preview.findings), !preview.findings.length && !isNews(preview.summary, card) && why, together]);
    case CardKind.Choice:
      return preview.question;
    case CardKind.Outside:
      return joined([`**To:** ${preview.to}`, `**Subject:** ${preview.subject}`, preview.body, card.why]);
  }
}

export const itemOf = (card: DeckCard, marks: InboxMarks): InboxItem => ({
  ...marks,
  id: card.id,
  agent: card.agent,
  chat: card.chat ?? null,
  title: card.title,
  body: cut(bodyOf(card), BODY_MAX),
  yes: card.members.length > 1 ? `${card.yesLabel}, all ${card.members.length}` : card.yesLabel,
  answers: card.preview.kind === CardKind.Offer ? (card.preview.answers ?? []) : [],
  sure: KIND_RULES[card.kind].risk !== Risk.Safe,
  undoes: [...(KIND_RULES[card.kind].yesUndoable ? [InboxAct.Yes] : []), ...(KIND_RULES[card.kind].noUndoable ? [InboxAct.No] : [])]
});

const MARKS = /[*_`#>]|^\s*-\s/gm;
const LINE_MAX = 140;

export const previewLine = (body: string): string => cut(body.replace(MARKS, '').replace(/\s+/g, ' ').trim(), LINE_MAX);

export const inOrder = <T extends Pick<InboxItem, 'at' | 'later'>>(items: T[]): T[] => [...items].sort((a, b) => Number(a.later) - Number(b.later) || b.at - a.at);
