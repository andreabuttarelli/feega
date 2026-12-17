import { reportOf, Screen } from '../../../../packages/site-grade/src/summary';
import type { Grade } from '../../../../packages/site-grade/src/types';
import { DesignSeverity, type DesignFinding, type DesignScore } from './design-audit';

const ERROR_PENALTY = 8;
const NAMES_NO_ELEMENT = new Set(['page', 'document', 'html']);
const ELEMENT_SELECTOR = /^[a-z][\w-]*([#.][\w-]+)*( > [a-z][\w-]*([#.][\w-]+)*)?$/;

const elementSelector = (selector: string): string | null => (NAMES_NO_ELEMENT.has(selector) || !ELEMENT_SELECTOR.test(selector) ? null : selector);

export const findingsOf = (grade: Grade): DesignFinding[] =>
  grade.categories.flatMap((category) =>
    category.findings.map((one) => ({
      rule: `score-${category.id}`,
      name: one.title,
      description: [one.value ? `Measured ${one.value}.` : '', one.why ?? '', one.fix ? `Fix: ${one.fix}` : ''].filter(Boolean).join(' '),
      severity: one.penalty >= ERROR_PENALTY ? DesignSeverity.Error : DesignSeverity.Warning,
      category: category.label,
      file: null,
      line: 0,
      selector: elementSelector(one.selector),
      snippet: '',
      ...(one.value ? { measured: one.value } : {}),
      ...(one.why ? { why: one.why } : {}),
      ...(one.fix ? { fix: one.fix } : {})
    }))
  );

export function scoreOf(desktop: Grade, mobile: Grade): DesignScore {
  const { score, letter, screens } = reportOf(desktop.url, desktop, mobile);

  return {
    score,
    letter,
    desktop: screens[Screen.Desktop].score,
    mobile: screens[Screen.Mobile].score,
    categories: desktop.categories.map(({ id, label, score: scored, reason }, i) => ({ id, label, score: scored, mobile: mobile.categories[i]?.score ?? scored, reason }))
  };
}
