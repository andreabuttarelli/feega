import { LOCK_COPY, Verdict, mapTexts, type Mapping } from '@feega/site-text/match';
import { REFUSAL_COPY, type Edit, type Refusal } from '@feega/site-text/apply';
import { flat } from '@feega/site-text/flat';
import { Phase, mountBar } from './bar';
import { Ask, type CommitReply, type SourcesReply } from './protocol';
import { draftText, textNodesOf, wrapped } from './page-texts';

type Entry = { node: Text; mapping: Mapping; before: string; span: HTMLElement | null };

const MARK = 'data-feega';
const EDITABLE = 'editable';
const LOCKED = 'locked';
const ACCENT = '#ff5a1f';
const GREY = '#8a8a8a';
const SHORT_SHA = 7;
const GUARD = '__feegaSiteEditor';

const STYLE = `
[${MARK}="${EDITABLE}"] { outline: 1px dashed ${ACCENT}99; outline-offset: 2px; cursor: text; }
[${MARK}="${EDITABLE}"]:hover { outline: 2px solid ${ACCENT}; }
[${MARK}="${LOCKED}"]:hover { outline: 1px dashed ${GREY}; outline-offset: 2px; cursor: not-allowed; }
[data-feega-span][contenteditable] { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
`;

const entries = new Map<Element, Entry>();
let phase = Phase.Idle;
let message = '';

const askBackground = <T>(request: object): Promise<T> => chrome.runtime.sendMessage(request);

const currentText = (entry: Entry): string => flat(entry.span ? entry.span.textContent ?? '' : entry.node.data);

const changed = (): Entry[] => [...entries.values()].filter((entry) => currentText(entry) !== entry.before);

function editsOf(list: Entry[]): Edit[] {
  const byKey = new Map<string, Edit>();
  for (const { mapping, span, node } of list) {
    if (mapping.verdict === Verdict.Editable) {
      const after = flat(span ? span.textContent ?? '' : node.data);
      byKey.set(`${mapping.file}:${mapping.occurrence}`, { file: mapping.file, before: mapping.text, after, occurrence: mapping.occurrence });
    }
  }

  return [...byKey.values()];
}

const bar = mountBar({
  send: () => void send(),
  discard: () => discard(),
  close: () => location.reload()
});

const refresh = () => bar.show(changed().length, phase, message);

function mark(element: Element, kind: string, reason: string) {
  element.setAttribute(MARK, kind);
  if (kind === LOCKED && !element.getAttribute('title')) {
    element.setAttribute('title', reason);
  }
}

function highlight(nodes: Text[], mappings: Mapping[]) {
  nodes.forEach((node, i) => {
    const mapping = mappings[i];
    const parent = node.parentElement!;
    const target = parent.childNodes.length > 1 && [...parent.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && flat((n as Text).data)).length > 1 ? wrapped(node) : parent;
    const entry: Entry = { node, mapping, before: mapping.text, span: target.dataset.feegaSpan ? target : null };
    entries.set(target, entry);
    mark(target, mapping.verdict === Verdict.Editable ? EDITABLE : LOCKED, mapping.verdict === Verdict.Locked ? LOCK_COPY[mapping.reason] : '');
  });
}

function edit(entry: Entry) {
  const span = entry.span ?? wrapped(entry.node);
  entry.span = span;
  span.contentEditable = 'plaintext-only';
  span.focus();
  const range = document.createRange();
  range.selectNodeContents(span);
  range.collapse(false);
  const selection = getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

function entryAt(target: EventTarget | null): { element: Element; entry: Entry } | null {
  for (let element = target as Element | null; element; element = element.parentElement) {
    const entry = entries.get(element);
    if (entry) {
      return { element, entry };
    }
  }

  return null;
}

function onClick(event: MouseEvent) {
  const hit = entryAt(event.target);
  if (!hit) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (hit.entry.mapping.verdict === Verdict.Locked) {
    message = LOCK_COPY[hit.entry.mapping.reason];
    refresh();
    return;
  }
  if (!(hit.element as HTMLElement).isContentEditable) {
    edit(hit.entry);
  }
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.target as HTMLElement).dataset?.feegaSpan) {
    event.preventDefault();
    (event.target as HTMLElement).blur();
  }
}

function discard() {
  for (const entry of changed()) {
    if (entry.span) {
      draftText(entry.span, entry.before);
    }
  }
  message = '';
  refresh();
}

const errorOf = (reply: { error?: string; refusal?: Refusal }) => reply.error ?? (reply.refusal ? REFUSAL_COPY[reply.refusal] : 'Failed');

async function send() {
  const pending = changed();
  phase = Phase.Sending;
  message = 'Sending…';
  refresh();
  const reply = await askBackground<CommitReply & { refusal?: Refusal }>({ ask: Ask.Commit, edits: editsOf(pending) });
  if (!reply.ok) {
    phase = Phase.Idle;
    message = errorOf(reply);
    refresh();
    return;
  }
  pending.forEach((entry) => (entry.before = currentText(entry)));
  phase = Phase.Done;
  message = `Sent · ${reply.sha.slice(0, SHORT_SHA)}`;
  refresh();
}

async function start() {
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.appendChild(style);
  message = 'Loading the source…';
  refresh();
  const reply = await askBackground<SourcesReply>({ ask: Ask.Sources });
  if (!reply.ok) {
    message = reply.error;
    refresh();
    return;
  }
  const nodes = textNodesOf(document);
  const mappings = mapTexts(reply.files, nodes.map((node) => node.data));
  highlight(nodes, mappings);
  const editable = mappings.filter((m) => m.verdict === Verdict.Editable).length;
  message = `${editable} of ${mappings.length} texts editable`;
  refresh();
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('input', refresh, true);
}

const host = window as unknown as Record<string, boolean>;
if (!host[GUARD]) {
  host[GUARD] = true;
  void start();
}
