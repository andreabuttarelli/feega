import { el, pill } from '../dom';
import { Wait, chosenLook, settled, type Column, type State } from './machine';
import { Device, FailReason, SLOTS, Source, type Look } from './model';
import { agentAvatar } from './avatar';
import { sampleOf, swatches } from './sample';

export type LooksHandlers = {
  pick: (slot: number) => void;
  more: () => void;
  choose: () => void;
  back: () => void;
  change: (slot: number, words: string) => void;
  openChange: (slot: number | null) => void;
  open: (slot: number | null) => void;
  stop: () => void;
  retry: (slot: number) => void;
  use: (slot: number) => void;
};

export enum LooksStyle {
  Classic = 'classic',
  Chat = 'chat'
}

export type LooksView = { changing: number | null; opened: number | null };

const SOURCE_TITLE: Record<Source, string> = { [Source.NewLook]: 'pick a look', [Source.Figma]: 'your design system', [Source.Penpot]: 'your design system' };
const SOURCE_NAME: Record<Source, string> = { [Source.NewLook]: '', [Source.Figma]: 'Figma', [Source.Penpot]: 'Penpot' };
const CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>';

const PERCENT = 100;

const trackOf = (column: Extract<Column, { wait: Wait.Working }>) => {
  const track = el('div', { class: 'np-track wide' }, el('i'));
  track.style.setProperty('--p', `${Math.round((column.step / column.steps) * PERCENT)}%`);

  return track;
};

const working = (column: Extract<Column, { wait: Wait.Working }>) =>
  el(
    'div',
    { class: 'np-frame busy' },
    el('div', { class: 'np-skeleton' }, el('i'), el('i'), el('i'), el('b')),
    el('div', { class: 'np-agent' }, el('span', { class: 'np-avatar' }, agentAvatar(column.role)), el('span', { class: 'np-agent-name', text: column.role }), el('span', { class: 'np-agent-doing', text: column.slow ? SLOW_TEXT : column.doing }))
  );

const SLOW_TEXT = 'Taking longer than usual';

const FAIL_TEXT: Record<FailReason, string> = {
  [FailReason.Timeout]: 'This took too long.',
  [FailReason.Unreadable]: 'The answer could not be used.',
  [FailReason.AgentGone]: 'Your agent stopped.',
  [FailReason.NotSignedIn]: 'Your agent is not signed in.',
  [FailReason.Cancelled]: 'Stopped.'
};

const failedColumn = (slot: number, reason: FailReason, on: LooksHandlers) =>
  el(
    'div',
    { class: 'np-col waiting failed' },
    el('div', { class: 'np-frame busy' }, el('div', { class: 'np-skeleton' }, el('i'), el('i'), el('i'), el('b')), el('div', { class: 'np-agent' }, el('span', { class: 'np-agent-name', text: FAIL_TEXT[reason] }), pill('Try again', 'outline small', () => on.retry(slot)))),
    el('div', { class: 'np-meta' }, el('div', { class: 'np-name', text: 'No look here' }), el('div', { class: 'np-mood', text: 'The other looks are fine. Use one, or try this one again.' }))
  );

const WAITING_TEXT = 'Waiting for an agent';

const waitingMeta = (column?: Extract<Column, { wait: Wait.Working }>) =>
  el('div', { class: 'np-meta' }, el('div', { class: 'np-name', text: column ? `Step ${column.step} of ${column.steps}` : WAITING_TEXT }), ...(column ? [trackOf(column)] : []), el('div', { class: 'np-mood', text: 'A look is a headline, a button, a card, two fonts' }));

const typeLine = (look: Look) => `${look.display} + ${look.body}`;

const meta = (look: Look, picked: boolean) =>
  el(
    'div',
    { class: 'np-meta' },
    el('div', { class: 'np-name-row' }, el('div', { class: 'np-name', text: look.name }), ...(picked ? [el('span', { class: 'np-tick', html: CHECK })] : [])),
    el('div', { class: 'np-mood', text: look.mood }),
    swatches(look),
    el('div', { class: 'np-spec' }, el('span', { text: look.display === look.body ? look.display : typeLine(look) }), el('span', { text: `Corners ${look.radius}` }))
  );

const changeBox = (slot: number, on: LooksHandlers) => {
  const input = el('input', { class: 'np-input' }) as HTMLInputElement;
  input.placeholder = 'Say what to change';
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter' && input.value.trim()) {
      on.change(slot, input.value);
    }
  });
  queueMicrotask(() => input.focus());

  return el('div', { class: 'np-change' }, input, pill('Go', 'primary small', () => input.value.trim() && on.change(slot, input.value)));
};

const readyColumn = (state: State, view: LooksView, slot: number, look: Look, on: LooksHandlers, style: LooksStyle) => {
  const picked = state.picked === slot;
  const column = el(
    'div',
    { class: `np-col${picked ? ' picked' : ''}`, on: () => on.open(slot) },
    el('div', { class: 'np-frame' }, sampleOf(look)),
    meta(look, picked),
    ...(style === LooksStyle.Chat ? [] : view.changing === slot ? [changeBox(slot, on)] : [el('button', { class: 'np-link-action', text: 'Change with words', on: () => on.openChange(slot) })])
  );
  column.querySelector('.np-link-action')?.addEventListener('click', (event) => event.stopPropagation());
  column.querySelector('.np-change')?.addEventListener('click', (event) => event.stopPropagation());

  return column;
};

const column = (state: State, view: LooksView, slot: number, on: LooksHandlers, style: LooksStyle) => {
  const entry = state.columns[slot];
  if (entry?.wait === Wait.Ready) {
    return readyColumn(state, view, slot, entry.look, on, style);
  }

  if (entry?.wait === Wait.Failed) {
    return failedColumn(slot, entry.reason, on);
  }

  const busy = entry?.wait === Wait.Working ? entry : undefined;

  return el('div', { class: 'np-col waiting' }, busy ? working(busy) : el('div', { class: 'np-frame busy' }, el('div', { class: 'np-skeleton' }, el('i'), el('i'), el('i'), el('b'))), waitingMeta(busy));
};

const OPEN_HINT = 'Desktop and phone';

const opened = (state: State, slot: number, on: LooksHandlers) => {
  const entry = state.columns[slot];
  if (entry?.wait !== Wait.Ready) {
    return null;
  }
  const { look } = entry;

  return el(
    'div',
    { class: 'np-screen open' },
    el(
      'div',
      { class: 'np-open-head' },
      el('div', { class: 'np-open-title' }, el('span', { class: 'np-name', text: look.name }), el('span', { class: 'np-mood', text: look.mood })),
      swatches(look),
      el('span', { class: 'np-open-hint', text: OPEN_HINT }),
      el('span', { class: 'grow' }),
      pill('Back', 'outline', () => on.open(null)),
      pill('This one', 'np-cta', () => on.use(slot))
    ),
    el('div', { class: 'np-open-stage' }, el('div', { class: 'np-desktop' }, sampleOf(look, Device.Desktop)), el('div', { class: 'np-phone' }, sampleOf(look, Device.Phone)))
  );
};

const list = (title: string, lines: string[], kind: string) => el('div', { class: `np-list ${kind}` }, el('div', { class: 'np-list-title', text: title }), ...lines.map((line) => el('div', { class: 'np-list-line', text: line })));

const typeSpecimen = (look: Look) => {
  const sample = el('div', { class: 'np-type' }, el('div', { class: 'np-type-display', text: look.display }), el('div', { class: 'np-type-body', text: `${look.body}. The quick brown fox jumps over the lazy dog.` }));
  sample.style.setProperty('--d', `'${look.display}'`);
  sample.style.setProperty('--b', `'${look.body}'`);

  return sample;
};

const swatchRow = (look: Look) => {
  const entries = Object.entries(look.palette);

  return el(
    'div',
    { class: 'np-palette' },
    ...entries.map(([key, colour]) => {
      const name = key.replace(/([A-Z])/g, ' $1').toLowerCase();
      const chip = el('span', { class: 'np-chip-colour' });
      chip.style.setProperty('--c', colour);

      return el('div', { class: 'np-colour' }, chip, el('span', { class: 'np-colour-name', text: name }), el('span', { class: 'np-colour-hex', text: colour }));
    })
  );
};

const importedBody = (state: State) => {
  const imported = state.imported;
  const entry = state.columns[0];
  if (!imported || entry?.wait !== Wait.Ready) {
    return el('div', { class: 'np-import' }, entry?.wait === Wait.Working ? working(entry) : el('div', { class: 'np-frame busy' }));
  }
  const { look } = imported;
  const corner = el('div', { class: 'np-corner' });
  corner.style.setProperty('--r', `${look.radius}px`);

  return el(
    'div',
    { class: 'np-import' },
    el('div', { class: 'np-import-sample' }, el('div', { class: 'np-frame' }, sampleOf(look)), el('div', { class: 'np-file', text: `${imported.fileName}, from ${SOURCE_NAME[imported.source]}` })),
    el(
      'div',
      { class: 'np-system' },
      el('div', { class: 'np-section' }, el('div', { class: 'np-section-title', text: 'Colours' }), swatchRow(look)),
      el('div', { class: 'np-section' }, el('div', { class: 'np-section-title', text: 'Type' }), typeSpecimen(look)),
      el('div', { class: 'np-section' }, el('div', { class: 'np-section-title', text: 'Corners' }), el('div', { class: 'np-corner-row' }, corner, el('span', { class: 'np-corner-text', text: `${look.radius} px` }))),
      el('div', { class: 'np-gaps' }, list('Found', imported.found, 'found'), list('Not in the file', imported.missing, 'missing'))
    )
  );
};

const bar = (state: State, on: LooksHandlers, style: LooksStyle) => {
  const ready = chosenLook(state) !== null;
  const choose = pill(state.source === Source.NewLook ? 'This one' : 'Use this design system', 'np-cta', on.choose);
  choose.toggleAttribute('disabled', !ready);
  const more = pill('Two more', 'outline', on.more);
  more.toggleAttribute('disabled', !settled(state));
  const working = SLOTS.some((slot) => state.columns[slot]?.wait !== Wait.Ready && state.columns[slot]?.wait !== Wait.Failed);

  return el('div', { class: 'np-bar' }, ...(style === LooksStyle.Chat ? [] : [el('button', { class: 'np-link-action', text: 'Change the request', on: on.back })]), el('span', { class: 'grow' }), ...(working ? [pill('Stop', 'outline', on.stop)] : []), ...(state.source === Source.NewLook ? [more] : []), choose);
};

export const looksView = (state: State, view: LooksView, on: LooksHandlers, style: LooksStyle = LooksStyle.Classic) =>
  (view.opened === null ? null : opened(state, view.opened, on)) ??
  el(
    'div',
    { class: 'np-screen looks' },
    el('div', { class: 'np-head' }, el('h1', { class: 'display np-title small', text: SOURCE_TITLE[state.source] }), el('p', { class: 'np-sub', text: state.source === Source.NewLook ? `Three directions for ${state.request.trim().replace(/[.]$/, '')}.` : `What we read from your ${SOURCE_NAME[state.source]} file.` })),
    state.source === Source.NewLook ? el('div', { class: 'np-cols' }, ...SLOTS.map((slot) => column(state, view, slot, on, style))) : importedBody(state),
    bar(state, on, style)
  );
