import { describe, expect, it } from 'vitest';
import type { Grade } from '../../../../packages/site-grade/src/types';
import { DesignSeverity } from './design-audit';
import { findingsOf, scoreOf } from './score-findings';

const grade: Grade = {
  url: 'http://localhost:5173/',
  title: 'App',
  viewport: 1440,
  score: 62,
  letter: 'D',
  elements: 200,
  categories: [
    {
      id: 'typography',
      label: 'Typography',
      weight: 9,
      score: 70,
      reason: '12 font sizes',
      findings: [
        { title: 'Heading leading too loose', selector: 'div.hero > h1.title', value: '1.4', why: 'Headings read tighter at 0.7 to 1.15.', fix: 'Set line-height: 1.05.', penalty: 9 },
        { title: 'Too many sizes', selector: 'page', value: '12 sizes', why: 'Short scales read as a system.', fix: 'Keep six sizes.', penalty: 3 }
      ]
    },
    {
      id: 'slop',
      label: 'AI slop',
      weight: 30,
      score: 43,
      reason: 'reads AI-made',
      findings: [{ title: 'Purple gradient', selector: 'C01 · ai-design-tells', value: 'linear-gradient(135deg, #6366f1, #8b5cf6)', why: 'Default brand colour of generated sites.', fix: 'Use your own colour.', penalty: 0 }]
    },
    {
      id: 'layout',
      label: 'Layout',
      weight: 8,
      score: 90,
      reason: '1 rule failed',
      findings: [{ title: 'Footer missing legal links', selector: 'footer.site > nav…', value: '0 links', why: 'Visitors look for privacy.', fix: 'Add privacy and terms.', penalty: 4 }]
    }
  ]
};

describe('design score findings', () => {
  const found = findingsOf(grade);

  it('turns each engine finding into a design finding with its category', () => {
    expect(found).toHaveLength(4);
    expect(found[0]).toMatchObject({ rule: 'score-typography', name: 'Heading leading too loose', category: 'Typography', file: null, line: 0, snippet: '' });
  });

  it('joins the reason and the fix in the description', () => {
    expect(found[0].description).toBe('Measured 1.4. Headings read tighter at 0.7 to 1.15. Fix: Set line-height: 1.05.');
  });

  it('leaves the snippet empty so the selector alone finds the element', () => {
    expect(found.every((one) => one.snippet === '')).toBe(true);
  });

  it('keeps a real element selector so the finding lands on the element', () => {
    expect(found[0].selector).toBe('div.hero > h1.title');
  });

  it('drops selectors that name no element: page, document, a rule id, a truncated path', () => {
    expect(found.map((one) => one.selector)).toEqual(['div.hero > h1.title', null, null, null]);
  });

  it('marks a heavy penalty as an error and the rest as warnings', () => {
    expect(found.map((one) => one.severity)).toEqual([DesignSeverity.Error, DesignSeverity.Warning, DesignSeverity.Warning, DesignSeverity.Warning]);
  });
});

const phone: Grade = {
  ...grade,
  viewport: 390,
  score: 50,
  letter: 'F',
  categories: grade.categories.map((category) => ({ ...category, score: category.score - 20, findings: [] }))
};

describe('design score summary', () => {
  it('keeps the overall score of both screens and a desktop and phone score per category', () => {
    expect(scoreOf(grade, phone)).toEqual({
      score: 58,
      letter: 'F',
      desktop: 62,
      mobile: 50,
      categories: [
        { id: 'typography', label: 'Typography', score: 70, mobile: 50, reason: '12 font sizes' },
        { id: 'slop', label: 'AI slop', score: 43, mobile: 23, reason: 'reads AI-made' },
        { id: 'layout', label: 'Layout', score: 90, mobile: 70, reason: '1 rule failed' }
      ]
    });
  });
});
