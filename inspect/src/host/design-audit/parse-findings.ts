import { relative } from 'node:path';
import { DesignSeverity, type DesignFinding } from './design-audit';

const SEVERITY: Record<string, DesignSeverity> = { warning: DesignSeverity.Warning, error: DesignSeverity.Error };

const URL_FILE = /^https?:\/\//;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function findingOf(raw: Record<string, unknown>, root: string): DesignFinding {
  const file = text(raw.file);

  return {
    rule: text(raw.antipattern),
    name: text(raw.name),
    description: text(raw.description),
    severity: SEVERITY[text(raw.severity)] ?? DesignSeverity.Warning,
    category: text(raw.category),
    file: file === '' || URL_FILE.test(file) ? null : relative(root, file),
    line: typeof raw.line === 'number' ? raw.line : 0,
    selector: text(raw.selector) || null,
    snippet: text(raw.snippet)
  };
}

export function parseFindings(output: string, root: string): DesignFinding[] | null {
  try {
    const parsed: unknown = JSON.parse(output);

    return Array.isArray(parsed) ? parsed.filter((one): one is Record<string, unknown> => typeof one === 'object' && one !== null).map((one) => findingOf(one, root)) : null;
  } catch {
    return null;
  }
}
