import { LOCK_COPY, Verdict, mapTexts, type Mapping } from '@feega/site-text/match';
import { REFUSAL_COPY, type Edit, type Refusal } from '@feega/site-text/apply';
import { flat } from '@feega/site-text/flat';
import { Phase, mountBar } from './bar';
import { createDrafts, occurrenceOf, ownTextOf } from '@feega/site-overlay/drafts';
import { Ask, type CommitReply, type SourcesReply } from './protocol';
import { textNodesOf, wrapped } from '@feega/site-overlay/page-texts';

type Entry = { id: string; node: Text; mapping: Mapping; el: HTMLElement };

const MARK = 'data-feega';
const EDITABLE = 'editable';
const SHARED = 'shared';
const LOCKED = 'locked';
const ACCENT = '#ff5a1f';
const GREY = '#8a8a8a';
const SHORT_SHA = 7;
const GUARD = '__feegaSiteEditor';
const OBSERVE = { childList: true, subtree: true, characterData: true };

const STYLE = `
[${MARK}="${EDITABLE}"], [${MARK}="${SHARED}"] { outline: 1px dashed ${ACCENT}99; outline-offset: 2px; cursor: text; }
[${MARK}="${SHARED}"] { outline-style: dotted; }
[${MARK}="${EDITABLE}"]:hover, [${MARK}="${SHARED}"]:hover { outline: 2px solid ${ACCENT}; }
[${MARK}="${LOCKED}"]:hover { outline: 1px dashed ${GREY}; outline-offset: 2px; cursor: not-allowed; }
[data-feega-span][contenteditable] { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
`;

const entries = new Map<Element, Entry>();
const drafts = createDrafts(document);
let phase = Phase.Idle;
let message = '';

const askBackground = <T>(request: object): Promise<T> => chrome.runtime.sendMessage(request);

const changedEntries = (): Entry[] => [...entries.values()].filter((entry) => drafts.changed().includes(entry.id));

const sharedOf = (text: string): Entry[] => [...entries.values()].filter((entry) => entry.mapping.verdict === Verdict.Shared && entry.mapping.text === text);

function editsOf(list: Entry[]): Edit[] {
  const byKey = new Map<string, Edit>();
  for (const { el, mapping } of list) {
    const after = flat(el.textContent ?? '');
    const places = mapping.verdict === Verdict.Shared ? mapping.places : mapping.verdict === Verdict.Editable ? [mapping] : [];
    for (const { file, occurrence } of places) {
      byKey.set(`${file}:${occurrence}`, { file, before: mapping.text, after, occurrence });
    }
  }

  return [...byKey.values()];
}

const changeCount = () => new Set(changedEntries().map((entry) => entry.mapping.text)).size;

const bar = mountBar({
  send: () => void send(),
  discard: () => discard(),
  close: () => location.reload()
});

const refresh = () => bar.show(changeCount(), phase, message);

const KIND_OF: Record<Verdict, string> = { [Verdict.Editable]: EDITABLE, [Verdict.Shared]: SHARED, [Verdict.Locked]: LOCKED };

function titleOf(mapping: Mapping): string {
  if (mapping.verdict === Verdict.Shared) {
    return `Used in ${mapping.places.length} places. Editing changes all of them`;
  }

  return mapping.verdict === Verdict.Locked ? LOCK_COPY[mapping.reason] : '';
}

function highlight(nodes: Text[], mappings: Mapping[]) {
  nodes.forEach((node, i) => {
    const mapping = mappings[i];
    const parent = node.parentElement!;
    const mixed = [...parent.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE && flat((child as Text).data)).length > 1;
    const el = mixed ? wrapped(node) : parent;
    const entry: Entry = { id: `e${i}`, node, mapping, el };
    entries.set(el, entry);
    el.setAttribute(MARK, KIND_OF[mapping.verdict]);
    if (mapping.verdict !== Verdict.Editable && !el.getAttribute('title')) {
      el.setAttribute('title', titleOf(mapping));
    }
    if (mapping.verdict !== Verdict.Locked) {
      drafts.track(entry.id, el, mapping.text, occurrenceOf(document, node));
    }
  });
}

function edit(entry: Entry) {
  const span = wrapped(entry.node);
  entries.delete(entry.el);
  entry.el = span;
  entries.set(span, entry);
  span.setAttribute(MARK, KIND_OF[entry.mapping.verdict]);
  span.contentEditable = 'plaintext-only';
  span.focus();
  const range = document.createRange();
  range.selectNodeContents(span);
  range.collapse(false);
  const selection = getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

function entryAt(target: EventTarget | null): Entry | null {
  for (let element = target as Element | null; element; element = element.parentElement) {
    const entry = entries.get(element);
    if (entry) {
      return entry;
    }
  }

  return null;
}

function onClick(event: MouseEvent) {
  const entry = entryAt(event.target);
  if (!entry) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (entry.mapping.verdict === Verdict.Locked) {
    message = LOCK_COPY[entry.mapping.reason];
    refresh();
    return;
  }
  message = entry.mapping.verdict === Verdict.Shared ? `Editing all ${entry.mapping.places.length} places` : '';
  if (!entry.el.isContentEditable) {
    edit(entry);
  }
  refresh();
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Enter' && (event.target as HTMLElement).dataset?.feegaSpan) {
    event.preventDefault();
    (event.target as HTMLElement).blur();
  }
}

function onInput(event: Event) {
  const entry = entryAt(event.target);
  if (!entry) {
    return;
  }
  const after = flat(entry.el.textContent ?? '');
  const group = entry.mapping.verdict === Verdict.Shared ? sharedOf(entry.mapping.text) : [entry];
  group.forEach((member) => drafts.set(member.id, after));
  observer.disconnect();
  drafts.apply();
  observer.observe(document.body, OBSERVE);
  refresh();
}

function discard() {
  for (const entry of changedEntries()) {
    drafts.set(entry.id, entry.mapping.text);
  }
  observer.disconnect();
  for (const entry of entries.values()) {
    if (entry.mapping.verdict !== Verdict.Locked) {
      const node = ownTextOf(entry.el);
      if (node) {
        node.data = entry.mapping.text;
      }
    }
  }
  observer.observe(document.body, OBSERVE);
  message = '';
  refresh();
}

const errorOf = (reply: { error?: string; refusal?: Refusal }) => reply.error ?? (reply.refusal ? REFUSAL_COPY[reply.refusal] : 'Failed');

async function send() {
  const pending = changedEntries();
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
  for (const entry of pending) {
    const text = flat(entry.el.textContent ?? '');
    drafts.drop(entry.id);
    entry.mapping = { ...entry.mapping, text } as Mapping;
    drafts.track(entry.id, entry.el, text, occurrenceOf(document, ownTextOf(entry.el)!));
  }
  phase = Phase.Done;
  message = `Sent · ${reply.sha.slice(0, SHORT_SHA)}`;
  refresh();
}

const observer = new MutationObserver(() => {
  observer.disconnect();
  drafts.apply();
  observer.observe(document.body, OBSERVE);
  refresh();
});

async function start() {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(STYLE);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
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
  const editable = mappings.filter((m) => m.verdict !== Verdict.Locked).length;
  message = `${editable} of ${mappings.length} texts editable`;
  refresh();
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('input', onInput, true);
  observer.observe(document.body, OBSERVE);
}

const host = window as unknown as Record<string, boolean>;
if (!host[GUARD]) {
  host[GUARD] = true;
  void start();
}
