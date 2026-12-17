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
      description: one.fix ? `${one.why ?? ''} Fix: ${one.fix}`.trim() : (one.why ?? ''),
      severity: one.penalty >= ERROR_PENALTY ? DesignSeverity.Error : DesignSeverity.Warning,
      category: category.label,
      file: null,
      line: 0,
      selector: elementSelector(one.selector),
      snippet: one.value
    }))
  );

export const scoreOf = (grade: Grade): DesignScore => ({
  score: grade.score,
  letter: grade.letter,
  categories: grade.categories.map(({ id, label, score, reason }) => ({ id, label, score, reason }))
});
