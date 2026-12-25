import { IssueKind, RULES, type Issue } from './site-issues';
import { px } from './px';

type Titled = { src: string | null; text: string };

export type RoleLook = { src: string | null; text: string; size: number; weight: number; color: string; radius: number; fill: string; border: string };

export type DesignFacts = {
  roles?: Record<string, RoleLook>;
  titles: (Titled & { words: number; size?: number; weight?: number; color?: string })[];
  crowded: { src: string | null; count: number }[];
  fonts: string[];
  sizes: number[];
  slop: (Titled & { words: string[] })[];
  noAlt: (string | null)[];
  smallTargets: (Titled & { w: number; h: number })[];
  viewportTied?: { src: string | null; tag: string; growth: number }[];
};

const limit = (kind: IssueKind): number => RULES[kind].threshold ?? 0;

const issueOf = (kind: IssueKind, message: string, src: string | null): Issue => ({ kind, severity: RULES[kind].severity, message, src, count: 1 });

const MESSAGES = {
  title: (words: number) => `The main title has ${words} words: a visitor reads it in a glance only under ${limit(IssueKind.TitleLong)}. Keep the promise, move the detail below.`,
  crowd: (count: number) => `${count} buttons share the main colour in one section: the visitor can't tell which one matters. Keep one primary, make the rest secondary.`,
  fonts: (fonts: string[]) => `${fonts.length} fonts in use (${fonts.join(', ')}): more than ${limit(IssueKind.FontsMany)} reads as noise. Pick one for text, at most one for titles.`,
  sizes: (sizes: number[]) => `${sizes.length} text sizes (${sizes.map(px).join(', ')}px): a clear hierarchy needs about 5. Snap them to a scale.`,
  slop: (words: string[]) => `Filler words: ${words.join(', ')}. They say nothing a visitor can check. Say what it does, with a number or an example.`,
  alt: () => 'This image has no description: screen readers skip it and search engines can\'t read it. Add an alt, or alt="" if it is decoration.',
  tied: (tag: string) => `<${tag}> grows with the screen height. The canvas shows the page in a frame as tall as the page, so it fills the frame and pushes the rest out of sight. Size it by its content, cap it with height plus max-height, or use a fixed min-height instead of vh/svh/dvh.`,
  tap: (w: number, h: number) => `${px(w)}×${px(h)}px is hard to tap: a finger needs ${limit(IssueKind.TapSmall)}×${limit(IssueKind.TapSmall)}px. Grow the padding.`
};

export function designIssues(facts: DesignFacts | undefined): Issue[] {
  if (!facts) {
    return [];
  }

  return [
    ...facts.titles.filter((title) => title.words > limit(IssueKind.TitleLong)).map((title) => issueOf(IssueKind.TitleLong, MESSAGES.title(title.words), title.src)),
    ...facts.crowded.filter((group) => group.count > limit(IssueKind.PrimaryCrowd)).map((group) => issueOf(IssueKind.PrimaryCrowd, MESSAGES.crowd(group.count), group.src)),
    ...(facts.fonts.length > limit(IssueKind.FontsMany) ? [issueOf(IssueKind.FontsMany, MESSAGES.fonts(facts.fonts), null)] : []),
    ...(facts.sizes.length > limit(IssueKind.SizesMany) ? [issueOf(IssueKind.SizesMany, MESSAGES.sizes(facts.sizes), null)] : []),
    ...facts.slop.map((copy) => issueOf(IssueKind.CopySlop, MESSAGES.slop(copy.words), copy.src)),
    ...facts.noAlt.map((src) => issueOf(IssueKind.ImageNoAlt, MESSAGES.alt(), src)),
    ...facts.smallTargets.map((target) => issueOf(IssueKind.TapSmall, MESSAGES.tap(target.w, target.h), target.src)),
    ...(facts.viewportTied ?? []).map((tied) => issueOf(IssueKind.ViewportTied, MESSAGES.tied(tied.tag), tied.src))
  ];
}

