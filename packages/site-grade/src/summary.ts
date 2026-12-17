import { letterOf } from './letter';
import type { Category, Finding, Grade } from './types';

export enum Screen {
  Desktop = 'desktop',
  Mobile = 'mobile'
}

export const VIEWPORT_WIDTH: Record<Screen, number> = { [Screen.Desktop]: 1440, [Screen.Mobile]: 390 };

const DESKTOP_SHARE = 0.7;
const FINDINGS_KEPT = 3;
const LABEL_WIDTH = 24;
const SCORE_WIDTH = 8;

export type CategorySummary = {
  readonly id: Category['id'];
  readonly label: string;
  readonly weight: number;
  readonly score: number;
  readonly reason: string;
  readonly findings: readonly Finding[];
};

export type ScreenSummary = {
  readonly viewport: number;
  readonly score: number;
  readonly letter: string;
  readonly categories: readonly CategorySummary[];
};

export type ScoreReport = {
  readonly url: string;
  readonly title: string;
  readonly score: number;
  readonly letter: string;
  readonly screens: Record<Screen, ScreenSummary>;
};

const summarise = (grade: Grade): ScreenSummary => ({
  viewport: grade.viewport,
  score: grade.score,
  letter: grade.letter,
  categories: grade.categories.map(({ id, label, weight, score, reason, findings }) => ({ id, label, weight, score, reason, findings: findings.slice(0, FINDINGS_KEPT) }))
});

export function reportOf(url: string, desktop: Grade, mobile: Grade): ScoreReport {
  const score = Math.round(desktop.score * DESKTOP_SHARE + mobile.score * (1 - DESKTOP_SHARE));

  return { url, title: desktop.title, score, letter: letterOf(score), screens: { [Screen.Desktop]: summarise(desktop), [Screen.Mobile]: summarise(mobile) } };
}

const cell = (text: string | number, width: number): string => String(text).padEnd(width);

export function tableOf(report: ScoreReport): string {
  const { desktop, mobile } = report.screens;
  const head = `${report.url}  ${report.score}/100 (${report.letter})  desktop ${desktop.score}  mobile ${mobile.score}`;
  const rows = desktop.categories.map((category, i) => `${cell(category.id, LABEL_WIDTH)}${cell(category.score, SCORE_WIDTH)}${cell(mobile.categories[i]?.score ?? '-', SCORE_WIDTH)}${category.reason}`);
  const header = `${cell('category', LABEL_WIDTH)}${cell('desktop', SCORE_WIDTH)}${cell('mobile', SCORE_WIDTH)}reason`;

  return [head, '', header, ...rows].join('\n');
}
