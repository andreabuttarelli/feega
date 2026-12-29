import { changedSince, type UndoFile } from './proposals/undo-store';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { sourceCache } from './source-cache';
import { isGoogleFont } from './google-font';
import { stylePatch, type LiveAt } from '@feega/live-edit/class-patch';
import { bareLength } from '@feega/live-edit/bare-length';
import { cssModuleRule, type ClassUses } from '@feega/live-edit/css-module';
import type { FileChange, ReadFile } from '@feega/live-edit/files';
import type { Structured } from '@feega/live-edit/move-into';
import { containedFull, inside, liveAtOf, reader, tokenOf } from '@feega/live-edit/live-ask';
import { ClassFamily, LiveProp } from '@feega/live-edit/live-fields';
import { callSiteText } from '@feega/live-edit/call-site-text';
import { propText } from '@feega/live-edit/prop-text';
import { WriteFailed, writeAll, type Put } from './atomic-write-all';
import { DESIGN_CONFIG, ExceptionOp, configText, withExceptions } from './design-config';
import { IgnoreOp, type Ignored } from '../messages';
import { IGNORED_CONFIG, ignoredText, withIgnored } from './ignored-config';
import { formMessageWritten } from './content/form-messages';
import { formatWritten } from './content/formats';
import { cellWritten, translatedText } from './content/translations';
import { seoWritten, type SeoAsk } from './content/seo';
import type { Edit as TextEdit } from '@feega/site-text/apply';
import type { CellWrite } from '@feega/site-text/i18n-table';
import { literalText } from '@feega/live-edit/literal-text';
import { rangeOf } from '@feega/live-edit/breakpoints';
import { textVariant, type RuleWriter } from '@feega/live-edit/text-variant';
import { moveNode, type Place } from '@feega/live-edit/move-node';
import { detachComponent, type Which } from '@feega/live-edit/detach-component';
import { globalSheetOf, googleFontImport, googleFontLink } from '@feega/live-edit/font-wiring';
import { replaceEverywhere } from '@feega/live-edit/font-replace';
import { VariableHome, saveVariable, variableName } from '@feega/live-edit/save-variable';
import { addedCss, AddKind, AddPlace, AddStyle } from '@feega/live-edit/add-node';
import { wrapperCss, type WrapTag } from '@feega/live-edit/wrap-node';
import { componentInsert, type PlacedComponent } from '@feega/live-edit/component-insert';
import { libraryInsert, type InsertItem } from '@feega/live-edit/library-insert';
import type { LoopMove } from '@feega/live-edit/move-loop-item';
import type { Usage } from '@feega/live-edit/move-usage';
import { StructureOp, structure } from '@feega/live-edit/structure';
import { editMany, type Planned } from '@feega/live-edit/edit-many';
import { MotionOp, planMotion, type MotionEdit } from '@feega/live-edit/motion-edit';
import { motionMeta } from '@feega/live-edit/motion-meta';
import { DEFAULT_ANIMATION_CSS, declaresKeyframes, keyframed, sheetOf } from '@feega/live-edit/motion-add';
import { scanMotion } from '@feega/live-edit/motion-scan';
import { planDesign, scanDesign, type DesignEdit, type Item } from '@feega/live-edit/design-system';
import { scanTypography } from '@feega/live-edit/type-styles';
import { scanButtons } from '@feega/live-edit/detached-buttons';
import { isSettings } from './settings-safe/settings-path';
import { scanUnlinkedText } from '@feega/live-edit/unlinked-text';
import { scanUnlinkedScales } from '@feega/live-edit/unlinked-scales';
import { planLink, scanUnlinked, type Exception, type Occurrence } from '@feega/live-edit/unlinked-colours';
import { homeOf } from '@feega/live-edit/token-home';
import { planImport, type ImportRow, type Skipped as ImportSkipped } from '@feega/live-edit/token-import';
import { structureMany, type Skipped, type Target } from '@feega/live-edit/structure-many';
import { pageRule } from '@feega/live-edit/page-rule';
import { ElementState } from '@feega/live-edit/element-state';
import { markupFirst } from '@feega/live-edit/markup-first';
import { classRule } from '@feega/live-edit/class-rule';
import { Scope, scopedRule } from '@feega/live-edit/scoped-rule';
import { styleAttr, type Css } from '@feega/live-edit/style-attr';
import { targetOf } from '@feega/live-edit/breakpoints';
import { DEFAULT_THEME, combinedMedia, themeTarget } from '@feega/live-edit/themes';
import { detectLibrary } from '@feega/live-edit/icon-library';
import { swapIcon } from '@feega/live-edit/icon-swap';
import { svgMarkup } from '@feega/live-edit/svg-markup';
import { addGo, type GoAsk } from '@feega/live-edit/go-action';
import { linkWrite, type LinkEdit } from '@feega/live-edit/link-edit';
import { attributeWrite } from '@feega/live-edit/attribute-edit';
import { framerAt, framerWriteAt, type MotionField } from '@feega/live-edit/framer-motion';
import { imagesDirOf } from './image-copy';
import { imageReplace } from './image-replace';
import { retag } from '@feega/live-edit/retag';
import { applyProps, type Applied } from '@feega/live-edit/apply-props';
import { OpKind, type Place as OpPlace, type Proposal } from '@feega/plugin-api/protocol';
import { figmaMessage } from './figma-paste/clipboard';
import { figmaMarkup } from './figma-paste/markup';
import { designMarkup, type DesignMarkup, type PasteOptions } from './design-paste/emit';
import type { PenpotScene } from './penpot-paste/penpot-scene';
import { ownsStyles, withComponentRules } from './figma-paste/style-block';
import { DesignTool } from './design-tool';
import { Styling, type ApplyAsk, type EditAsk, type ImpactAsk } from '../messages';
import { StylingChoice } from '../settings';
import { stylingOf } from './styling';
import { textStyleOf } from './text-style';
import { breakpointsOf } from './breakpoints';
import { themesOf } from './themes';
import { proposalChanges } from './proposal';
import { filesIn } from './wiring';
import { scanProject } from './project-scan';
import { overrideOf, removeOverride, writeOverride } from '../../../packages/source-map/src/variants-store';
import { Kind, bytesOf, type Sessions } from './git-session/sessions';

export type StructureAsk = { op: StructureOp; at: string; to?: string; usage?: Usage; loop?: LoopMove; instance?: number; add?: { kind: AddKind; src?: string; place?: AddPlace; markup?: string }; wrap?: WrapTag } & HandoffAsk;

export type DetachAsk = { at: string; usage: string; which: Which };

export type ManyAsk = { op: StructureOp; targets: { at: string; instance?: number }[]; wrap?: WrapTag } & HandoffAsk;

export const ALREADY_SET = 'Already set';

export type Written = { ok: true; path: string; written: string; note?: string; unchanged?: true; created?: boolean; selected?: LiveAt; instance?: number; changes?: FileChange[]; touched?: FileChange[] } | { ok: false; reason: string; at?: LiveAt };

export type DesignPass = { items: Item[]; colour: ReturnType<typeof scanUnlinked>; text: ReturnType<typeof scanUnlinkedText>; scale: ReturnType<typeof scanUnlinkedScales>; buttons: ReturnType<typeof scanButtons>; types: ReturnType<typeof scanTypography> };

type Changes = { ok: true; changes: FileChange[] } | { ok: false; reason: string; at?: LiveAt };

type CssWriter = { write: (read: ReadFile, at: LiveAt, css: Css, viewport?: number, scope?: Scope, inner?: string, state?: ElementState, media?: string | null, within?: string | null, uses?: ClassUses) => Promise<Changes>; note?: string };

const single = (write: typeof scopedRule): CssWriter['write'] => async (read, at, css, viewport, scope, inner, state, media, within) => {
  const out = await write(read, at, css, viewport, scope, inner, state, media, within);
  return out.ok ? { ok: true, changes: [out.change] } : out;
};

const SCOPED: CssWriter = { write: single(scopedRule) };
const MODULE: CssWriter = { write: cssModuleRule };
const inlineStyle = single(styleAttr);

const HIDING: CssWriter = { write: inlineStyle };

const INLINE: CssWriter = {
  write: async (read, at, css, viewport, scope, inner, state = ElementState.Default, media, within) => {
    const needs = state !== ElementState.Default ? state : typeof media === 'string' ? 'a breakpoint or theme' : within ? 'a theme' : null;
    return needs ? { ok: false, reason: `${at.file}:${at.line}: ${needs} needs a stylesheet rule, this file has none`, at } : inlineStyle(read, at, css, viewport, scope, inner);
  },
  note: 'inline style: this file has no stylesheet'
};

const CSS_WRITERS: Record<string, CssWriter> = {
  svelte: SCOPED,
  vue: SCOPED,
  astro: SCOPED,
  jsx: MODULE,
  js: MODULE,
  mjs: MODULE,
  tsx: MODULE
};

const STAGED_WRITES: Record<string, (from: string, to: string) => string | null> = { astro: markupFirst };

const stagedOf = (file: string) => STAGED_WRITES[file.slice(file.lastIndexOf('.') + 1)];

export type Settle = () => Promise<void>;

const cssWriterOf = (file: string): CssWriter => CSS_WRITERS[file.slice(file.lastIndexOf('.') + 1)] ?? INLINE;

const afterChanges = (read: ReadFile, changes: FileChange[]): ReadFile => async (path) => changes.find((c) => c.path === path)?.after ?? read(path);

const mergedChanges = (first: FileChange[], more: FileChange[]): FileChange[] => [
  ...first.map((c) => ({ ...c, after: more.find((m) => m.path === c.path)?.after ?? c.after })),
  ...more.filter((m) => !first.some((c) => c.path === m.path))
];

async function ruled(read: ReadFile, out: Extract<Structured, { ok: true }>, css: Css): Promise<Structured> {
  const target = out.selected;
  if (!target || !Object.keys(css).length) {
    return out;
  }

  const rule = await cssWriterOf(target.file).write(afterChanges(read, out.changes), target, css);
  return rule.ok ? { ...out, changes: mergedChanges(out.changes, rule.changes) } : rule;
}

export enum Commit {
  Write = 'write',
  Preview = 'preview',
  Record = 'record'
}

const PROBE_CSS: Css = { 'outline-offset': '7.25px' };

export type Step = { full: string; before: string; after: string; encoding?: 'base64'; variant?: string }[];

export type Change = { id: number; at: string; prop: string; value: string; scope: string; files: string[]; time: number; was?: string; selector?: string; page?: string; viewport?: number };

type HandoffAsk = { was?: string; selector?: string; route?: string; viewport?: number };

const noted = (ask: HandoffAsk): Pick<Change, 'was' | 'selector' | 'page' | 'viewport'> => ({
  ...(ask.was ? { was: ask.was } : {}),
  ...(ask.selector ? { selector: ask.selector } : {}),
  ...(ask.route ? { page: ask.route } : {}),
  ...(typeof ask.viewport === 'number' ? { viewport: ask.viewport } : {})
});

const NOTHING_TO_UNDO = 'nothing to undo';
const NOTHING_TO_REDO = 'nothing to redo';
const BOARD_LAYOUT = /^\.feega\/boards\/[^/]+\/board\.json$/;
const layoutIds = (text: string): string[] | null => {
  if (!text) {
    return [];
  }
  try {
    return (JSON.parse(text).items ?? []).map((item: { id: string }) => item.id);
  } catch {
    return null;
  }
};
const onlyRearranged = (now: string, expected: string): boolean => {
  const known = layoutIds(expected);

  return layoutIds(now)?.every((id) => known?.includes(id)) ?? false;
};
const changedSinceStep = (path: string, now: string, expected: string): boolean => now !== expected && !(BOARD_LAYOUT.test(path) && onlyRearranged(now, expected));
const CHANGED_SINCE = 'a file changed after the edit: not restored';
const TURN_UNDONE = 'undid a turn';
const FONT_CLASS = /^font-\['(.+)'\]$/;
const fontNameOf = (value = '') => value.match(FONT_CLASS)?.[1].replaceAll('_', ' ') ?? value;
const FONT_NOT_LOADED = 'no global stylesheet or page head found: the font is named but not loaded';
const DESIGN_SCOPE = 'design system';
const NOTHING_TO_IMPORT = 'Nothing to import: every selected token already matches.';

export type ImportDraft = { path: string; content: string; encoding?: 'base64' };

const importLabel = (tokens: number, files: number, from: DesignTool) => (files === 0 ? `${tokens} from ${from}` : `${tokens} tokens and ${files} files from ${from}`);
const MOTION_SCOPE = 'motion';
const NO_TAILWIND_SHEET = 'no stylesheet that imports Tailwind to hold the animation';
const FONT_CONFIGS = ['tailwind.config.mjs', 'tailwind.config.cjs'];

export type Begun = { step: Step; what: Omit<Change, 'id' | 'files' | 'time'> };

export type Snapshot = { root?: string; steps: { step: Step; change: Change }[]; undone: { step: Step; change: Change }[] };

export type ActiveVariant = () => string | null;

export type Checkpoints = Pick<Sessions, 'record' | 'discardPlan'>;

const AGENT_PROP = 'agent';

const labelOf = (change: Pick<Change, 'prop' | 'scope' | 'value' | 'at'>) => (change.prop === AGENT_PROP && change.scope ? change.scope : [change.prop, change.value, change.at && `at ${change.at}`].filter(Boolean).join(' '));

export type AgentDelta = { path: string; before: Buffer | null; after: Buffer | null };

const textOf = (bytes: Buffer | null): { text: string; encoding?: 'base64' } => {
  if (bytes === null) {
    return { text: '' };
  }

  const text = bytes.toString('utf8');

  return Buffer.from(text, 'utf8').equals(bytes) ? { text } : { text: bytes.toString('base64'), encoding: 'base64' };
};

export function fileEdits(root: string, choice: () => StylingChoice = () => StylingChoice.Auto, saved?: Snapshot, settle: Settle = async () => undefined, activeVariant: ActiveVariant = () => null, checkpoints?: Checkpoints, begin: (begun: Begun) => Promise<void> = async () => undefined, classUses?: ClassUses) {
  const readNow = (): ReadFile => {
    const id = activeVariant();
    const real = reader(root);

    return id ? async (path) => (await overrideOf(root, id, path).catch(() => null)) ?? real(path) : real;
  };

  const paths = new Map<Step, Change>();
  const restore = (list: Snapshot['steps']) => list.map(({ step, change }) => (paths.set(step, change), step));
  const steps: Step[] = restore(saved?.steps ?? []);
  const undone: Step[] = restore(saved?.undone ?? []);
  const log: Change[] = steps.map((s) => paths.get(s)!).reverse();
  let nextId = Math.max(0, ...log.map((c) => c.id));
  let meta: Omit<Change, 'id' | 'files' | 'time'> = { at: '', prop: '', value: '', scope: '' };
  let turn: Promise<unknown> = Promise.resolve();
  const batchOf = new Map<Step, number>();
  let nextBatch = 0;

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work, work);
    turn = next.catch(() => undefined);
    return next;
  };

  const unwritten = (out: Written): Written => (out.ok && !out.touched?.length && !out.created ? { ...out, unchanged: true, note: ALREADY_SET } : out);

  async function writtenAll(changes: FileChange[], token: string, note?: string, mode = Commit.Write, kind = Kind.Edit, deleted: string[] = []): Promise<Written> {
    const step: Step = [];
    const moving = changes.filter((c) => c.before !== c.after);
    if (mode === Commit.Preview) {
      return { ok: true, path: changes[0]?.path ?? '', written: token, note, changes: moving };
    }
    if (!moving.length) {
      return { ok: true, path: changes[0]?.path ?? '', written: token, note };
    }
    const variant = activeVariant() ?? undefined;
    for (const change of moving) {
      const full = await containedFull(root, change.path);
      if (!full) {
        return { ok: false, reason: `${change.path} is outside the workspace` };
      }
      step.push({ full, before: change.before, after: change.after, encoding: change.encoding, variant: change.encoding ? undefined : variant });
    }
    const redo = [...undone];
    if (mode === Commit.Write) {
      await begin({ step, what: meta });
      await Promise.all(step.filter((s) => !s.variant).map((s) => mkdir(dirname(s.full), { recursive: true })));
    }
    steps.push(step);
    undone.length = 0;
    const change = { ...meta, id: ++nextId, files: moving.map((c) => c.path), time: Date.now() };
    log.unshift(change);
    paths.set(step, change);
    const refused = mode === Commit.Write ? await committed(step, kind === Kind.Discard, deleted) : null;
    if (refused) {
      steps.pop();
      undone.push(...redo);
      log.shift();
      paths.delete(step);
      return { ok: false, reason: refused };
    }
    await checkpointed(kind, step, change);
    return { ok: true, path: changes[0]?.path ?? '', written: token, note, touched: moving };
  }

  const checkpointed = async (kind: Kind, step: Step, change: Change, from: 'before' | 'after' = 'before', to: 'before' | 'after' = 'after') => {
    const files = step.filter((s) => !s.variant).map((s) => ({ path: relative(root, s.full), before: bytesOf(s[from], s.encoding), after: bytesOf(s[to], s.encoding) }));
    if (checkpoints && files.length) {
      await checkpoints.record({ kind, label: labelOf(change), files, agent: change.prop === AGENT_PROP ? change.value : undefined });
    }
  };

  const callers = async () => (await scanProject(root, Infinity)).sources.map((full) => relative(root, full));

  async function edited(ask: EditAsk, extra: FileChange[] = [], mode = Commit.Write, view: ReadFile = readNow()): Promise<Written> {
    meta = { at: ask.at, prop: ask.prop, value: ask.value ?? '', scope: ask.cls ? `class .${ask.cls.name}` : (ask.scope ?? ''), ...noted(ask) };
    const written = (changes: FileChange[], token: string, note?: string) => writtenAll([...changes, ...extra.filter((e) => !changes.some((c) => c.path === e.path))], token, note, mode);
    const bare = bareLength(ask.css);
    if (bare) {
      return { ok: false, reason: `${bare} needs a unit, like ${bare === 'font-size' ? '16px' : '8px'}` };
    }
    const breakpoint = ask.breakpoint === undefined ? undefined : targetOf(await breakpointsOf(root), ask.breakpoint);
    if (breakpoint === null) {
      return { ok: false, reason: `${ask.breakpoint} is not a breakpoint of this project` };
    }
    const theme = ask.theme === undefined || ask.theme === DEFAULT_THEME ? undefined : themeTarget(await themesOf(root), ask.theme);
    if (theme === null) {
      return { ok: false, reason: `${ask.theme} is not a theme of this project` };
    }
    const media = theme ? combinedMedia(breakpoint?.media, theme.media) : breakpoint?.media;
    const within = theme?.within;
    if (ask.cls) {
      const out = await classRule(view, ask.cls, ask.css ?? {}, ask.viewport, ask.state, media, within);
      return out.ok ? written(out.changes, '') : out;
    }
    if (ask.page) {
      const out = await pageRule(view, ask.page, ask.css ?? {}, ask.viewport, media, within);
      if (!out.ok) {
        return out;
      }
      const done = await written(out.changes, '');
      return done.ok && out.created ? { ...done, created: true } : done;
    }
    const at = liveAtOf(ask.at);
    if (!at || !inside(root, at.file)) {
      return { ok: false, reason: `${ask.at} is not a file:line:col inside the workspace` };
    }
    if (ask.prop === LiveProp.Text) {
      const formatted = ask.format ? await formatWritten(root, ask.at, ask.format) : null;
      const translated = formatted ?? (ask.locale ? await translatedText(root, ask.at, ask.value ?? '', ask.locale, ask.was) : null);
      const range = ask.breakpoint === undefined ? null : rangeOf(ask.breakpoint);
      const rules: RuleWriter = (read, where, css, mediaText) => cssWriterOf(where.file).write(read, where, css, undefined, Scope.Class, undefined, undefined, mediaText ?? null);
      const variant = range && !translated ? await textVariant(view, { at, value: ask.value ?? '', was: ask.was ?? '', range, set: await breakpointsOf(root), style: textStyleOf(await stylingOf(root, choice())), rules }) : null;
      const out = variant ?? translated ?? (await callSiteText(view, callers, at, ask.value ?? '', ask.was)) ?? (await propText(view, callers, at, ask.value ?? '', ask.was, ask.instance)) ?? (await literalText(view, at, ask.value ?? '', ask.was, ask.instance));
      if (!out.ok) {
        return out;
      }
      return out.changes.length ? written(out.changes, '') : { ok: true, path: at.file, written: '' };
    }

    if ((await stylingOf(root, choice())) === Styling.Css) {
      const writer = ask.family === ClassFamily.Hidden ? HIDING : cssWriterOf(at.file);
      const out = await writer.write(view, at, ask.css ?? {}, ask.viewport, ask.scope, ask.inner, ask.state, media, within, classUses);
      return out.ok ? written(out.changes, '', writer.note) : out;
    }

    if (ask.inner) {
      return { ok: false, reason: `${at.file}:${at.line}: this ${ask.inner} comes from raw markup; style it from the parent's stylesheet`, at };
    }

    if (theme?.variant === null) {
      return { ok: false, reason: `${ask.theme} has no Tailwind variant: style it from a stylesheet`, at };
    }
    const variant = theme ? [breakpoint?.variant, theme.variant].filter(Boolean).join(':') : breakpoint?.variant;
    const token = await tokenOf(root, ask);
    const out = await stylePatch(view, at, { prop: ask.prop, family: ask.family, value: token ?? ask.value ?? '', side: ask.side, viewport: ask.viewport, state: ask.state, variant });
    if (out.skipped.length) {
      return { ok: false, reason: out.skipped[0] };
    }
    return out.files.length || extra.length ? written(out.files, token ?? '') : { ok: true, path: at.file, written: token ?? '' };
  }

  async function targetsOf(ask: ImpactAsk): Promise<string[] | null> {
    const at = liveAtOf(ask.at);
    if (!at) {
      return null;
    }
    if ((await stylingOf(root, choice())) !== Styling.Css) {
      return [at.file];
    }
    const out = await edited({ ...ask, prop: LiveProp.Color, value: undefined, css: PROBE_CSS }, [], Commit.Preview);
    return out.ok ? (out.changes ?? []).map((c) => c.path) : null;
  }

  async function fontWiring(read: ReadFile, family: string, google: boolean): Promise<{ changes: FileChange[]; unloaded: boolean }> {
    if (!google) {
      return { changes: [], unloaded: false };
    }
    const sheet = await globalSheetOf(read);
    const wiring = sheet ? await googleFontImport(read, sheet, family) : await googleFontLink(read, family);
    return { changes: wiring ? [wiring] : [], unloaded: !sheet && !wiring };
  }

  async function fontEdited(ask: EditAsk, google: boolean): Promise<Written> {
    const wiring = await fontWiring(readNow(), fontNameOf(ask.value), google);
    const out = await edited(ask, wiring.changes);
    return out.ok && wiring.unloaded ? { ...out, note: FONT_NOT_LOADED } : out;
  }

  async function editedMany(asks: EditAsk[], google: boolean): Promise<Written> {
    const planned = await editMany(readNow(), asks, async (view, ask): Promise<Planned> => {
      const out = await edited(ask, [], Commit.Preview, view);
      return out.ok ? { ok: true, changes: out.changes ?? [] } : out;
    });
    if (!planned.ok) {
      return planned;
    }
    const wiring = await fontWiring(afterChanges(readNow(), planned.changes), fontNameOf(asks[0].value), google);
    meta = { at: `${asks.length} elements`, prop: asks[0].prop, value: asks[0].value ?? '', scope: '', ...noted(asks[0]) };
    const out = await writtenAll(mergedChanges(planned.changes, wiring.changes), '');
    return out.ok && wiring.unloaded ? { ...out, note: FONT_NOT_LOADED } : out;
  }

  const sourceFiles = sourceCache();
  const scanResults = new Map<string, { version: number; value: unknown }>();

  async function projectSources(signal?: AbortSignal): Promise<{ path: string; text: string }[]> {
    const scan = await scanProject(root, Infinity);
    const paths = [...new Set([...scan.sheets, ...scan.sources].map((full) => relative(root, full)).concat(FONT_CONFIGS))];
    const live = readNow();
    const shared = activeVariant() === null;
    const read: ReadFile = async (path) => (signal?.aborted ? null : shared ? sourceFiles.read(join(root, path)) : live(path));
    const files = await Promise.all(paths.map(async (path) => ({ path, text: await read(path) })));
    return files.filter((f): f is { path: string; text: string } => f.text !== null);
  }

  function resultOf<T>(key: string, sources: { path: string; text: string }[], scan: (sources: { path: string; text: string }[]) => T): T {
    const version = sourceFiles.version();
    const held = scanResults.get(key);
    if (held?.version === version && activeVariant() === null) {
      return held.value as T;
    }
    const value = scan(sources);
    scanResults.set(key, { version, value });

    return value;
  }

  async function scanned<T>(key: string, scan: (sources: { path: string; text: string }[]) => T): Promise<T> {
    return resultOf(key, await projectSources(), scan);
  }

  async function designPassed(exceptions: Exception[], signal: AbortSignal): Promise<DesignPass | null> {
    const sources = await projectSources(signal);
    if (signal.aborted) {
      return null;
    }

    return resultOf(`pass${JSON.stringify(exceptions)}`, sources, () => ({ items: scanDesign(sources), colour: scanUnlinked(sources, []), text: scanUnlinkedText(sources, []), scale: scanUnlinkedScales(sources, []), buttons: scanButtons(sources, exceptions), types: scanTypography(sources) }));
  }

  async function designApplied(edit: DesignEdit): Promise<Written> {
    const planned = await planDesign(readNow(), scanDesign(await projectSources()), edit);
    if (!planned.ok) {
      return planned;
    }
    const [kind] = edit.id.split(':');
    meta = { at: '', prop: kind, value: edit.value ?? Object.values(edit.parts ?? {}).join(' '), scope: DESIGN_SCOPE };
    const wiring = await fontWiring(afterChanges(readNow(), planned.changes), edit.loads ?? '', edit.loads !== undefined);
    const out = await writtenAll(mergedChanges(planned.changes, wiring.changes), '');
    return out.ok && wiring.unloaded ? { ...out, note: FONT_NOT_LOADED } : out;
  }

  async function driftLinked(occurrences: Occurrence[]): Promise<Written> {
    const planned = await planLink(readNow(), occurrences);
    if (!planned.ok) {
      return planned;
    }
    meta = { at: '', prop: 'style', value: `link ${occurrences.length}`, scope: DESIGN_SCOPE };

    return writtenAll(planned.changes, '');
  }

  const EXCEPTION_VALUES: Record<ExceptionOp, (list: Exception[]) => string> = {
    [ExceptionOp.Add]: (list) => (list.length === 1 ? list[0].literal : `${list.length} exceptions`),
    [ExceptionOp.Restore]: (list) => `restore ${list.length === 1 ? list[0].literal : `${list.length} exceptions`}`
  };

  async function exceptionsEdited(op: ExceptionOp, list: Exception[]): Promise<Written> {
    const before = await configText(root);
    meta = { at: '', prop: 'exception', value: EXCEPTION_VALUES[op](list), scope: DESIGN_SCOPE };

    return writtenAll([{ path: DESIGN_CONFIG, before, after: withExceptions(before, op, list) }], '');
  }

  async function ignoredEdited(op: IgnoreOp, list: Ignored[]): Promise<Written> {
    const before = await ignoredText(root);
    meta = { at: '', prop: 'ignore', value: `${op === IgnoreOp.Restore ? 'restore ' : ''}${list.length === 1 ? list[0].text : `${list.length} problems`}`, scope: DESIGN_SCOPE };

    return writtenAll([{ path: IGNORED_CONFIG, before, after: withIgnored(before, op, list) }], '');
  }

  async function googleFontChanges(families: string[], read: ReadFile): Promise<FileChange[]> {
    const changes: FileChange[] = [];

    for (const family of [...new Set(families)].filter(isGoogleFont)) {
      const wiring = await fontWiring(afterChanges(read, changes), family, true);
      changes.push(...wiring.changes);
    }

    return changes;
  }

  async function tokensImported(rows: ImportRow[], drafts: ImportDraft[], fonts: string[], from: DesignTool, mode: Commit): Promise<{ written: Written; skipped: ImportSkipped[]; created: string | null }> {
    const sources = await projectSources();
    const planned = rows.length ? await planImport(sources, rows, await homeOf(readNow())) : { changes: [], skipped: [] };
    const created = planned.changes.find((change) => change.before === '' && change.path.endsWith('.css'))?.path ?? null;
    const files = await Promise.all(drafts.map(async ({ path, content, encoding }): Promise<FileChange> => ({ path, before: (await readNow()(path)) ?? '', after: content, encoding })));
    const fontChanges = await googleFontChanges(fonts, afterChanges(readNow(), [...planned.changes, ...files]));
    const changes = mergedChanges([...planned.changes, ...files], fontChanges);
    if (!changes.length) {
      return { written: { ok: false, reason: planned.skipped[0]?.reason ?? NOTHING_TO_IMPORT }, skipped: planned.skipped, created: null };
    }
    meta = { at: '', prop: 'tokens', value: importLabel(rows.length, drafts.length, from), scope: DESIGN_SCOPE };

    return { written: await writtenAll(changes, '', undefined, mode), skipped: planned.skipped, created };
  }

  async function motionScanned() {
    const files = await projectSources();

    return scanMotion(Object.fromEntries(files.map((f) => [f.path, f.text])));
  }

  async function motionWritten(edit: MotionEdit): Promise<Written> {
    meta = { ...motionMeta(edit), scope: MOTION_SCOPE };
    const planned = await planMotion(readNow(), edit);

    return planned.ok ? writtenAll(planned.changes, '') : planned;
  }

  async function motionAdded(rawAt: string): Promise<Written> {
    const at = liveAtOf(rawAt);
    if (!at || !inside(root, at.file)) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }

    return (await stylingOf(root, choice())) === Styling.Tailwind ? tailwindAdded(at) : stylesheetAdded(at);
  }

  async function tailwindAdded(at: LiveAt): Promise<Written> {
    const files = await projectSources();
    const sheet = sheetOf(Object.fromEntries(files.map((f) => [f.path, f.text])));

    return sheet ? motionWritten({ op: MotionOp.Add, ...at, sheet }) : { ok: false, reason: NO_TAILWIND_SHEET };
  }

  async function stylesheetAdded(at: LiveAt): Promise<Written> {
    meta = { ...motionMeta({ op: MotionOp.Add, ...at, sheet: '' }), scope: MOTION_SCOPE };
    const out = await cssWriterOf(at.file).write(readNow(), at, { animation: DEFAULT_ANIMATION_CSS });
    if (!out.ok) {
      return out;
    }

    const changes = keyframed(out.changes);

    return declaresKeyframes(changes) ? writtenAll(changes, '') : { ok: false, reason: `${at.file}: no stylesheet to hold the animation` };
  }

  async function fontReplaced(from: string, to: string, google: boolean): Promise<Written> {
    meta = { at: '', prop: 'font-family', value: to, scope: 'project' };
    const replaced = replaceEverywhere(await projectSources(), from, to);
    if (!replaced.length) {
      return { ok: false, reason: `${from} is not named in any source file` };
    }
    const wiring = await fontWiring(afterChanges(readNow(), replaced), to, google);
    const count = `Replaced ${from} with ${to} in ${replaced.length} ${replaced.length === 1 ? 'file' : 'files'}`;
    return writtenAll(mergedChanges(replaced, wiring.changes), to, wiring.unloaded ? `${count}. ${FONT_NOT_LOADED}` : count);
  }

  async function fontLoaded(family: string): Promise<Written> {
    meta = { at: '', prop: 'font-load', value: family, scope: 'project' };
    const wiring = await fontWiring(readNow(), family, true);
    return writtenAll(wiring.changes, family, wiring.unloaded ? FONT_NOT_LOADED : undefined);
  }

  async function iconSwapped(rawAt: string, name: string): Promise<Written> {
    meta = { at: rawAt, prop: 'icon', value: name, scope: '' };
    const at = liveAtOf(rawAt);
    if (!at || !inside(root, at.file)) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const library = detectLibrary((await readNow()('package.json')) ?? '');
    if (!library) {
      return { ok: false, reason: 'no icon library found in package.json' };
    }
    const out = await swapIcon(readNow(), at, name, library);
    return out.ok ? writtenAll([out.change], '') : out;
  }

  async function svgWritten(rawAt: string, markup: string, inner?: string): Promise<Written> {
    meta = { at: rawAt, prop: 'svg', value: '', scope: '' };
    const at = liveAtOf(rawAt);
    if (!at || !inside(root, at.file)) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await svgMarkup(readNow(), at, markup, inner);
    return out.ok ? writtenAll(out.changes, '') : out;
  }

  const placed = (rawAt: string): LiveAt | null => {
    const at = liveAtOf(rawAt);
    return at && inside(root, at.file) ? at : null;
  };

  async function linkWritten(rawAt: string, edit: LinkEdit, instance?: number): Promise<Written> {
    meta = { at: rawAt, prop: 'link', value: 'href' in edit ? edit.href : edit.opens, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await linkWrite(readNow(), at, edit, instance);
    return out.ok ? writtenAll(out.changes, '') : out;
  }

  async function attributeWritten(rawAt: string, name: string, value: string): Promise<Written> {
    meta = { at: rawAt, prop: name, value, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await attributeWrite(readNow(), at, name, value);
    return out.ok ? writtenAll([out.change], '') : out;
  }

  async function motionSet(rawAt: string, field: MotionField, value: string): Promise<Written> {
    meta = { at: rawAt, prop: field, value, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await framerWriteAt(readNow(), at, field, value);
    return out.ok ? writtenAll([out.change], '') : out;
  }

  async function framerShown(rawAt: string) {
    const at = placed(rawAt);
    return at ? framerAt(readNow(), at) : null;
  }

  async function imageWritten(rawAt: string, name: string, bytes: Uint8Array, appDir: string): Promise<Written> {
    meta = { at: rawAt, prop: 'image', value: name, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const world = { read: readNow(), exists: (path: string) => stat(join(root, path)).then(() => true, () => false), appDir: appDir ? `${appDir}/` : '', imagesDir: await imagesDirOf(root, appDir) };
    const out = await imageReplace(world, at, name, bytes);

    return out.ok ? writtenAll(out.changes, '') : out;
  }

  async function formMessageEdited(all: TextEdit[]): Promise<Written> {
    meta = { at: `${all[0]?.file}:1:1`, prop: 'form-message', value: all[0]?.after ?? '', scope: '' };
    const out = await formMessageWritten(root, all);

    return out.ok ? writtenAll(out.changes, '') : out;
  }

  async function cellEdited(ask: CellWrite): Promise<Written> {
    meta = { at: ask.row, prop: 'translation', value: ask.value, scope: ask.locale };
    const out = await cellWritten(root, ask);

    return out.ok ? writtenAll(out.changes, '') : out;
  }

  async function seoEdited(ask: SeoAsk): Promise<Written> {
    meta = { at: ask.route, prop: 'seo', value: Object.keys(ask.changes).join(', '), scope: '' };
    const out = await seoWritten(root, ask);

    return out.ok ? writtenAll(out.changes, '') : out;
  }

  async function retagWritten(rawAt: string, to: string): Promise<Written> {
    meta = { at: rawAt, prop: 'tag', value: to, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await retag(readNow(), at, to);
    if (!out.ok) {
      return out;
    }
    const written = await writtenAll([out.change], '');
    return written.ok ? { ...written, selected: at } : written;
  }

  async function propsPlanned(ask: ApplyAsk): Promise<Applied> {
    const usage = placed(ask.usage);
    if (!usage) {
      return { ok: false, reason: `${ask.usage} is not a file:line:col inside the workspace` };
    }
    return applyProps(readNow(), { component: ask.component, usage, which: ask.which, set: ask.set, remove: ask.remove });
  }

  async function propsWritten(ask: ApplyAsk): Promise<Written> {
    meta = { at: ask.usage, prop: 'props', value: [...Object.keys(ask.set), ...ask.remove].join(', '), scope: '' };
    const out = await propsPlanned(ask);
    if (!out.ok) {
      return out;
    }
    const note = out.skipped.length ? `Not written: ${out.skipped.join(', ')}` : undefined;
    return writtenAll([out.change, ...out.others], "", note);
  }

  async function goWritten(rawAt: string, ask: GoAsk): Promise<Written> {
    meta = { at: rawAt, prop: 'go', value: `${ask.go} ${ask.target}`, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await addGo(readNow(), at, ask);
    return out.ok ? writtenAll(out.changes, '') : out;
  }

  const put = (full: string, text: string, encoding?: 'base64', variant?: string) => {
    if (variant) {
      const file = relative(root, full);
      return text === '' ? removeOverride(root, variant, file) : writeOverride(root, variant, file, text);
    }

    return writeAll([{ full, text: text === '' ? null : text, encoding }]);
  };

  const putOf = (s: Step[number], text: string, removing: boolean): Put => ({ full: s.full, text: removing && text === '' ? null : text, encoding: s.encoding });

  async function committed(step: Step, removes: boolean, deleted: string[]): Promise<string | null> {
    const real = step.filter((s) => !s.variant);
    try {
      await Promise.all(step.map((s) => staged(s.full, s.before, s.after, s.encoding, s.variant)));
      await writeAll(real.map((s) => putOf(s, s.after, removes || deleted.includes(relative(root, s.full)))));
      await Promise.all(step.filter((s) => s.variant).map((s) => put(s.full, s.after, s.encoding, s.variant)));

      return null;
    } catch (error) {
      await writeAll(real.map((s) => putOf(s, s.before, true))).catch(() => undefined);

      return error instanceof WriteFailed ? `Nothing was changed. ${relative(root, error.file)}: ${error.reason}.` : (error as Error).message;
    }
  }

  const readStep = async (s: Step[number]) => {
    const real = () => readFile(s.full, s.encoding ?? 'utf8').catch(() => '');

    return s.variant ? ((await overrideOf(root, s.variant, relative(root, s.full)).catch(() => null)) ?? real()) : real();
  };

  async function staged(full: string, from: string, to: string, encoding?: 'base64', variant?: string) {
    const first = encoding || !from || !to ? null : stagedOf(full)?.(from, to);
    if (typeof first === 'string') {
      await put(full, first, undefined, variant);
      await settle();
    }
  }

  const halfway = ({ full, before, after, encoding, variant }: Step[number], text: string) => (variant !== undefined && after.startsWith(text)) || (!encoding && text === stagedOf(full)?.(before, after));

  async function resumed({ step, what }: Begun): Promise<Written | null> {
    const now = await Promise.all(step.map(readStep));
    if (now.every((text, i) => text === step[i].before)) {
      return null;
    }
    const changed = step.filter((file, i) => ![file.before, file.after].includes(now[i]) && !halfway(file, now[i])).map((file) => relative(root, file.full));
    if (changed.length) {
      return { ok: false, reason: `Feega stopped during "${labelOf(what)}" and ${changed.join(', ')} changed since. Check it, and do the edit again if it is missing.` };
    }
    try {
      await Promise.all(step.map((file, i) => (now[i] === file.after ? undefined : put(file.full, file.after, file.encoding, file.variant))));
    } catch (error) {
      return { ok: false, reason: `Feega stopped during "${labelOf(what)}" and could not finish it: ${error instanceof WriteFailed ? `${relative(root, error.file)}: ${error.reason}` : (error as Error).message}. Check ${step.map((file) => relative(root, file.full)).join(', ')}.` };
    }
    const known = steps.some((one) => one.length === step.length && one.every((file, i) => file.full === step[i].full && file.before === step[i].before && file.after === step[i].after));
    if (!known) {
      const change = { ...what, id: ++nextId, files: step.map((file) => relative(root, file.full)), time: Date.now() };
      steps.push(step);
      log.unshift(change);
      paths.set(step, change);
    }

    return { ok: true, path: relative(root, step[0].full), written: '' };
  }

  async function replay(from: Step[], to: Step[], expect: 'before' | 'after', write: 'before' | 'after', empty: string, kind: Kind): Promise<Written> {
    const step = from.at(-1);
    if (!step) {
      return { ok: false, reason: empty };
    }
    const now = await Promise.all(step.map(readStep));
    if (now.some((text, i) => changedSinceStep(relative(root, step[i].full), text, step[i][expect]))) {
      return { ok: false, reason: CHANGED_SINCE };
    }
    from.pop();
    const touched = step.filter((s) => !(keepSettings && isSettings(relative(root, s.full))));
    try {
      await Promise.all(touched.map((s) => staged(s.full, s[expect], s[write], s.encoding, s.variant)));
      await writeAll(touched.filter((s) => !s.variant).map((s) => putOf(s, s[write], true)));
      await Promise.all(touched.filter((s) => s.variant).map((s) => put(s.full, s[write], s.encoding, s.variant)));
    } catch (error) {
      await writeAll(touched.filter((s) => !s.variant).map((s) => putOf(s, s[expect], true))).catch(() => undefined);
      from.push(step);

      return { ok: false, reason: error instanceof WriteFailed ? `Nothing was changed. ${relative(root, error.file)}: ${error.reason}.` : (error as Error).message };
    }
    to.push(step);
    await checkpointed(kind, step, paths.get(step)!, expect, write);
    return { ok: true, path: step[0]?.full ?? '', written: '' };
  }

  let keepSettings = false;

  async function undoKeepingSettings(): Promise<Written> {
    keepSettings = true;
    try {
      return await undoStep();
    } finally {
      keepSettings = false;
    }
  }

  async function undoStep(): Promise<Written> {
    const out = await replay(steps, undone, 'after', 'before', NOTHING_TO_UNDO, Kind.Undo);
    const step = undone.at(-1);
    if (out.ok && step) {
      log.splice(log.indexOf(paths.get(step)!), 1);
    }
    return out;
  }

  async function redoOne(): Promise<Written> {
    const out = await replay(undone, steps, 'before', 'after', NOTHING_TO_REDO, Kind.Redo);
    const step = steps.at(-1);
    if (out.ok && step) {
      log.unshift(paths.get(step)!);
    }
    return out;
  }

  async function redoStep(): Promise<Written> {
    const batch = batchOf.get(undone.at(-1)!);
    let out = await redoOne();
    while (out.ok && batch !== undefined && batchOf.get(undone.at(-1)!) === batch) {
      out = await redoOne();
    }
    return out;
  }

  async function undoOnlySteps(ids: number[]): Promise<Written> {
    const found = ids.map((id) => [...paths].find(([step, c]) => c.id === id && steps.includes(step))?.[0]);
    if (found.length === 0 || found.some((step) => step === undefined)) {
      return { ok: false, reason: NOTHING_TO_UNDO };
    }
    const latestFirst = (found as Step[]).sort((a, b) => steps.indexOf(b) - steps.indexOf(a));
    const expected = new Map<string, string>();
    for (const step of latestFirst) {
      const now = await Promise.all(step.map((file) => (expected.has(file.full) ? expected.get(file.full)! : readStep(file))));
      if (now.some((text, i) => changedSinceStep(relative(root, step[i].full), text, step[i].after))) {
        return { ok: false, reason: CHANGED_SINCE };
      }
      step.forEach((file) => expected.set(file.full, file.before));
    }
    let out: Written = { ok: true, path: '', written: '' };
    for (const step of latestFirst) {
      out = await replay([step], [], 'after', 'before', NOTHING_TO_UNDO, Kind.Undo);
      if (!out.ok) {
        return out;
      }
      steps.splice(steps.indexOf(step), 1);
      log.splice(log.indexOf(paths.get(step)!), 1);
    }

    return out;
  }

  async function undoThroughStep(id: number): Promise<Written> {
    const target = [...paths].find(([step, c]) => c.id === id && steps.includes(step))?.[0];
    if (!target) {
      return { ok: false, reason: NOTHING_TO_UNDO };
    }
    const batch = ++nextBatch;
    let out: Written = { ok: true, path: '', written: '' };
    while (out.ok && steps.includes(target)) {
      const step = steps.at(-1)!;
      out = await undoStep();
      if (out.ok) {
        batchOf.set(step, batch);
      }
    }
    return out;
  }

  async function moved(from: string, to: string, place: Place, hand: HandoffAsk = {}): Promise<Written> {
    meta = { at: from, prop: 'order', value: `${place} ${to}`, scope: '', ...noted(hand) };
    const a = liveAtOf(from);
    const b = liveAtOf(to);
    if (!a || !b || !inside(root, a.file)) {
      return { ok: false, reason: `${from} is not a file:line:col inside the workspace` };
    }
    const out = await moveNode(readNow(), a, b, place);
    if (!out.ok) {
      return out;
    }
    const written = await writtenAll([out.change], '');
    return written.ok ? { ...written, selected: out.selected } : written;
  }

  async function restructured(ask: StructureAsk): Promise<Written> {
    const { op, at: rawAt, to: rawTo, usage, loop, instance, wrap } = ask;
    const tailwind = (await stylingOf(root, choice())) === Styling.Tailwind;
    const style = tailwind ? AddStyle.Tailwind : AddStyle.Plain;
    const add = ask.add && { ...ask.add, style };
    meta = { at: rawAt, prop: op, value: rawTo ?? usage?.from ?? '', scope: '', ...noted(ask) };
    const at = liveAtOf(rawAt);
    const to = rawTo ? (liveAtOf(rawTo) ?? undefined) : undefined;
    if (!at || !inside(root, at.file)) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const made = await structure(readNow(), { op, at, to, usage, loop, instance, add, style, wrap });
    const css = tailwind ? {} : op === StructureOp.Wrap ? wrapperCss(wrap) : add ? addedCss(add.kind) : {};
    const out = made.ok ? await ruled(readNow(), made, css) : made;
    const written = out.ok ? await writtenAll(out.changes, '', out.note) : out;
    return out.ok && written.ok ? { ...written, selected: out.selected, instance: out.instance } : written;
  }

  async function detached(rawAt: string, rawUsage: string, which: Which): Promise<Written> {
    meta = { at: rawAt, prop: 'detach', value: rawUsage, scope: '' };
    const element = placed(rawAt);
    const usage = placed(rawUsage);
    if (!element || !usage) {
      return { ok: false, reason: `${element ? rawUsage : rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await detachComponent(readNow(), { element, usage, which });
    const written = out.ok ? await writtenAll(out.changes, '') : out;
    return out.ok && written.ok ? { ...written, selected: out.selected } : written;
  }

  async function componentWritten(rawAt: string, place: AddPlace, component: PlacedComponent): Promise<Written> {
    meta = { at: rawAt, prop: 'component', value: component.name, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await componentInsert(readNow(), at, place, component);
    if (!out.ok) {
      return out;
    }
    const written = await writtenAll(out.changes, '', out.note);

    return written.ok ? { ...written, selected: out.selected } : written;
  }

  async function libraryWritten(rawAt: string, place: AddPlace, item: InsertItem, tokens: string): Promise<Written> {
    meta = { at: rawAt, prop: 'library', value: item.id, scope: '' };
    const at = placed(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }
    const out = await libraryInsert(readNow(), at, place, item, tokens);
    if (!out.ok) {
      return out;
    }
    const written = await writtenAll(out.changes, '', out.note);
    return written.ok ? { ...written, selected: out.selected } : written;
  }

  async function pageWritten(route: string, changes: FileChange[]): Promise<Written> {
    meta = { at: changes[0]?.path ?? '', prop: 'page', value: route, scope: '' };
    return writtenAll(changes, '');
  }

  const proposalDeps = (appDir: string) => ({ root, read: readNow(), files: () => filesIn(root), appDir, style: (read: ReadFile, at: LiveAt, css: Css) => cssWriterOf(at.file).write(read, at, css) });

  async function proposed(proposal: Proposal, appDir: string): Promise<Written> {
    const first = proposal.ops.find((op) => 'at' in op);
    meta = { at: first && 'at' in first ? (first.at ?? '') : '', prop: 'plugin', value: proposal.label, scope: '' };
    const out = await proposalChanges(proposal.ops, proposalDeps(appDir));
    return out.ok ? writtenAll(out.changes, '') : out;
  }

  async function figmaPasted(rawAt: string, html: string, place: OpPlace): Promise<Written> {
    const message = figmaMessage(html);
    if (!message) {
      return { ok: false, reason: 'the clipboard holds no Figma layers' };
    }

    return designPasted(rawAt, place, DesignTool.Figma, (options) => figmaMarkup(message, options));
  }

  function penpotPasted(rawAt: string, scene: PenpotScene, place: OpPlace): Promise<Written> {
    return designPasted(rawAt, place, DesignTool.Penpot, (options) => designMarkup(scene.nodes, options, DesignTool.Penpot, scene.sheetId));
  }

  async function designPasted(rawAt: string, place: OpPlace, tool: DesignTool, markupOf: (options: PasteOptions) => DesignMarkup | null): Promise<Written> {
    const at = liveAtOf(rawAt);
    if (!at) {
      return { ok: false, reason: `${rawAt} is not a file:line:col inside the workspace` };
    }

    const style = (await stylingOf(root, choice())) === Styling.Tailwind ? AddStyle.Tailwind : AddStyle.Plain;
    const pasted = markupOf({ file: at.file, style });
    if (!pasted) {
      return { ok: false, reason: `the ${tool} layers have nothing visible to paste` };
    }

    const op = { kind: OpKind.Markup as const, at: rawAt, place, markup: pasted.markup };
    const sheet = pasted.sheet;
    if (!sheet || !ownsStyles(at.file)) {
      return proposed({ label: tool, ops: [{ ...op, sheet }] }, '');
    }

    meta = { at: rawAt, prop: 'plugin', value: tool, scope: '' };
    const out = await proposalChanges([op], proposalDeps(''));
    return out.ok ? writtenAll(out.changes.map((c) => (c.path === at.file ? { ...c, after: withComponentRules(c.after, sheet) } : c)), '') : out;
  }

  async function agentWritten(path: string, content: string, agent: string): Promise<Written> {
    meta = { at: path, prop: 'agent', value: agent, scope: '' };
    const before = (await readNow()(path)) ?? '';
    return writtenAll([{ path, before, after: content }], '');
  }

  async function agentApplied(deltas: AgentDelta[], agent: string, summary: string): Promise<Written> {
    meta = { at: deltas[0]?.path ?? '', prop: AGENT_PROP, value: agent, scope: summary };
    const changes = deltas.map(({ path, before, after }) => {
      const was = textOf(before);
      const now = textOf(after);

      return { path, before: was.text, after: now.text, encoding: was.encoding ?? now.encoding };
    });

    return writtenAll(changes, '', undefined, Commit.Write, Kind.Edit, deltas.filter((d) => d.after === null).map((d) => d.path));
  }

  async function agentRecorded(path: string, before: string, after: string, agent: string): Promise<Written> {
    meta = { at: path, prop: 'agent', value: agent, scope: '' };
    return writtenAll([{ path, before, after }], '', undefined, Commit.Record);
  }

  async function turnTakenBack(files: UndoFile[]): Promise<Written> {
    for (const file of files) {
      if (((await readNow()(file.path)) ?? '') !== file.after) {
        return { ok: false, reason: changedSince(file.path) };
      }
    }
    meta = { at: files[0]!.path, prop: 'agent', value: TURN_UNDONE, scope: '' };
    const changes = files.map((file) => ({ path: file.path, before: file.after, after: file.before ?? '' }));
    const created = files.filter((file) => file.before === null).map((file) => file.path);

    return writtenAll(changes, '', undefined, Commit.Write, Kind.Edit, created);
  }

  async function sessionDiscarded(): Promise<Written> {
    meta = { at: '', prop: 'discard', value: 'session', scope: '' };
    const plan = await checkpoints!.discardPlan();
    const changes = plan.restore.filter((r) => !isSettings(r.path)).map((r) => {
      const before = textOf(r.before);
      const after = textOf(r.after);

      return { path: r.path, before: before.text, after: after.text, encoding: before.encoding ?? after.encoding };
    });
    const note = plan.left.length ? `Not restored, changed since Feega: ${plan.left.map((l) => l.path).join(', ')}` : undefined;

    return writtenAll(changes, '', note, Commit.Write, Kind.Discard);
  }

  const skippedNote = (total: number, skipped: Skipped[]): string | undefined => {
    const reasons = [...new Set(skipped.map((s) => s.reason))].join('; ');
    return skipped.length ? `${total - skipped.length} of ${total} changed · skipped: ${reasons}` : undefined;
  };

  async function restructuredMany(ask: ManyAsk): Promise<Written> {
    const { op, wrap } = ask;
    const tailwind = (await stylingOf(root, choice())) === Styling.Tailwind;
    const style = tailwind ? AddStyle.Tailwind : AddStyle.Plain;
    meta = { at: ask.targets[0]?.at ?? '', prop: op, value: `${ask.targets.length} elements`, scope: '', ...noted(ask) };
    const outside: Skipped[] = [];
    const targets: Target[] = [];
    for (const target of ask.targets) {
      const at = placed(target.at);
      if (at) {
        targets.push({ at, instance: target.instance });
        continue;
      }
      outside.push({ at: { file: target.at, line: 0, col: 0 }, reason: `${target.at} is not a file:line:col inside the workspace` });
    }
    const made = await structureMany(readNow(), { op, targets, style, wrap });
    if (!made.ok) {
      return made;
    }
    const css = tailwind ? {} : op === StructureOp.Wrap ? wrapperCss(wrap) : {};
    const out = await ruled(readNow(), { ok: true, changes: made.changes, selected: made.selected }, css);
    const note = skippedNote(ask.targets.length, [...outside, ...made.skipped]);
    const written = out.ok ? await writtenAll(out.changes, '', note ?? out.note) : out;
    return out.ok && written.ok ? { ...written, selected: out.selected } : written;
  }

  async function variableSaved(ask: EditAsk, name: string): Promise<Written> {
    const sheet = await globalSheetOf(readNow());
    if (!sheet) {
      return { ok: false, reason: 'no global stylesheet found to hold the variable' };
    }
    const before = (await readNow()(sheet)) ?? '';
    const tailwind = (await stylingOf(root, choice())) === Styling.Tailwind;
    const home = tailwind && before.includes('tailwindcss') ? VariableHome.Theme : VariableHome.Root;
    const change = { path: sheet, before, after: saveVariable(before, name, ask.value ?? '', home) };
    const css = Object.fromEntries(Object.keys(ask.css ?? {}).map((prop) => [prop, `var(${variableName(name, home)})`]));
    const applied: EditAsk = { ...ask, token: home === VariableHome.Theme ? name : `[var(${variableName(name, home)})]`, css };
    return edited(applied, [change]);
  }

  return {
    proposal: (proposal: Proposal, appDir: string) => inTurn(() => proposed(proposal, appDir)),
    figma: (at: string, html: string, place: OpPlace) => inTurn(() => figmaPasted(at, html, place)),
    penpot: (at: string, scene: PenpotScene, place: OpPlace) => inTurn(() => penpotPasted(at, scene, place)),
    agentWrite: (path: string, content: string, agent: string) => inTurn(() => agentWritten(path, content, agent)),
    turnUndo: (files: UndoFile[]) => inTurn(() => turnTakenBack(files)),
    agentRecord: (path: string, before: string, after: string, agent: string) => inTurn(() => agentRecorded(path, before, after, agent)),
    agentApply: (deltas: AgentDelta[], agent: string, summary: string) => inTurn(() => agentApplied(deltas, agent, summary)),
    saveVariable: (ask: EditAsk, name: string) => inTurn(() => variableSaved(ask, name)),
    structure: (ask: StructureAsk) => inTurn(() => restructured(ask)),
    resume: (begun: Begun) => inTurn(() => resumed(begun)),
    detach: (ask: DetachAsk) => inTurn(() => detached(ask.at, ask.usage, ask.which)),
    library: (at: string, place: AddPlace, item: InsertItem, tokens: string) => inTurn(() => libraryWritten(at, place, item, tokens)),
    component: (at: string, place: AddPlace, component: PlacedComponent) => inTurn(() => componentWritten(at, place, component)),
    page: (route: string, changes: FileChange[]) => inTurn(() => pageWritten(route, changes)),
    structureMany: (ask: ManyAsk) => inTurn(() => restructuredMany(ask)),
    move: (from: string, to: string, place: Place, hand: HandoffAsk = {}) => inTurn(() => moved(from, to, place, hand)),
    edit: (ask: EditAsk) => inTurn(async () => unwritten(await edited(ask))),
    editMany: (asks: EditAsk[], google: boolean) => inTurn(() => editedMany(asks, google)),
    designScan: (): Promise<Item[]> => inTurn(() => scanned('design', scanDesign)),
    designPass: (exceptions: Exception[], signal: AbortSignal) => inTurn(() => designPassed(exceptions, signal)),
    motionScan: () => inTurn(motionScanned),
    motion: (edit: MotionEdit) => inTurn(() => motionWritten(edit)),
    motionAdd: (at: string) => inTurn(() => motionAdded(at)),
    designApply: (edit: DesignEdit) => inTurn(() => designApplied(edit)),
    colourDrift: (exceptions: Exception[]) => inTurn(() => scanned(`colour${JSON.stringify(exceptions)}`, (sources) => scanUnlinked(sources, exceptions))),
    driftLink: (occurrences: Occurrence[]) => inTurn(() => driftLinked(occurrences)),
    driftExceptions: (op: ExceptionOp, list: Exception[]) => inTurn(() => exceptionsEdited(op, list)),
    problemsIgnored: (op: IgnoreOp, list: Ignored[]) => inTurn(() => ignoredEdited(op, list)),
    textDrift: (exceptions: Exception[]) => inTurn(() => scanned(`text${JSON.stringify(exceptions)}`, (sources) => scanUnlinkedText(sources, exceptions))),
    scaleDrift: (exceptions: Exception[]) => inTurn(() => scanned(`scale${JSON.stringify(exceptions)}`, (sources) => scanUnlinkedScales(sources, exceptions))),
    buttonScan: (exceptions: Exception[]) => inTurn(() => scanned(`buttons${JSON.stringify(exceptions)}`, (sources) => scanButtons(sources, exceptions))),
    typeScan: () => inTurn(() => scanned('type', scanTypography)),
    tokensImport: (rows: ImportRow[], drafts: ImportDraft[] = [], fonts: string[] = [], from: DesignTool = DesignTool.Figma, mode: Commit = Commit.Write) => inTurn(() => tokensImported(rows, drafts, fonts, from, mode)),
    preview: (ask: EditAsk) => inTurn(() => edited(ask, [], Commit.Preview)),
    targets: (ask: ImpactAsk) => inTurn(() => targetsOf(ask)),
    icon: (at: string, name: string) => inTurn(() => iconSwapped(at, name)),
    svg: (at: string, markup: string, inner?: string) => inTurn(() => svgWritten(at, markup, inner)),
    font: (ask: EditAsk, google: boolean) => inTurn(() => fontEdited(ask, google)),
    replaceFont: (from: string, to: string, google: boolean) => inTurn(() => fontReplaced(from, to, google)),
    loadFont: (family: string) => inTurn(() => fontLoaded(family)),
    link: (at: string, edit: LinkEdit, instance?: number) => inTurn(() => linkWritten(at, edit, instance)),
    attribute: (at: string, name: string, value: string) => inTurn(() => attributeWritten(at, name, value)),
    setMotion: (at: string, field: MotionField, value: string) => inTurn(() => motionSet(at, field, value)),
    framer: (at: string) => inTurn(() => framerShown(at)),
    cell: (ask: CellWrite) => inTurn(() => cellEdited(ask)),
    seo: (ask: SeoAsk) => inTurn(() => seoEdited(ask)),
    image: (at: string, name: string, bytes: Uint8Array, appDir: string) => inTurn(() => imageWritten(at, name, bytes, appDir)),
    formMessage: (all: TextEdit[]) => inTurn(() => formMessageEdited(all)),
    retag: (at: string, to: string) => inTurn(() => retagWritten(at, to)),
    propsPlan: (ask: ApplyAsk) => inTurn(() => propsPlanned(ask)),
    applyProps: (ask: ApplyAsk) => inTurn(() => propsWritten(ask)),
    go: (at: string, ask: GoAsk) => inTurn(() => goWritten(at, ask)),
    discardSession: () => inTurn(sessionDiscarded),
    undo: () => inTurn(undoStep),
    undoKeepingSettings: () => inTurn(undoKeepingSettings),
    redo: () => inTurn(redoStep),
    undoThrough: (id: number) => inTurn(() => undoThroughStep(id)),
    undoOnly: (id: number | number[]) => inTurn(() => undoOnlySteps(Array.isArray(id) ? id : [id])),
    later: (id: number): Change[] => {
      const at = log.findIndex((c) => c.id === id);
      return at < 0 ? [] : log.slice(0, at).map((c) => ({ ...c }));
    },
    history: (): Change[] => log.map((c) => ({ ...c })),
    canUndo: () => steps.length > 0,
    canRedo: () => undone.length > 0,
    nextUndo: (): Change | null => (steps.length ? { ...paths.get(steps.at(-1)!)! } : null),
    nextRedo: (): Change | null => (undone.length ? { ...paths.get(undone.at(-1)!)! } : null),
    forgetRedo: () => void (undone.length = 0),
    latest: () => log[0]?.id ?? null,
    beforeOf: (id: number): { full: string; before: string }[] => {
      const step = [...paths].find(([, c]) => c.id === id)?.[0];
      return step ? step.map(({ full, before }) => ({ full, before })) : [];
    },
    changesOf: (id: number): FileChange[] => {
      const entry = [...paths].find(([, c]) => c.id === id);
      return entry ? entry[0].map((s, i) => ({ path: entry[1].files[i] ?? s.full, before: s.before, after: s.after, encoding: s.encoding })) : [];
    },
    snapshot: (): Snapshot => ({ root, steps: steps.map((step) => ({ step, change: paths.get(step)! })), undone: undone.map((step) => ({ step, change: paths.get(step)! })) })
  };
}
