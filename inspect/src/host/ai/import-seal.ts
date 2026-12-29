import { basename } from 'node:path';
import { ActionClass, classOf } from '../governance/action-class';
import { PLACED } from '../design-data/placed';
import type { ToolView } from './agent-session';

const FEEGA_FOLDER = '.feega/';
const PATH_INPUTS = ['file_path', 'path', 'file', 'notebook_path'];
const WRITING_COMMAND = />|\b(sed|perl)\b.*\s-\w*i|\b(tee|mv|cp|rm|patch|truncate)\b|\bgit\s+(checkout|restore|apply)\b|writeFile/;

const filesOf = (text: string): string[] => {
  try {
    const { next, files } = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { next?: unknown; files?: unknown };

    return next === PLACED && Array.isArray(files) ? files.filter((file): file is string => typeof file === 'string' && !file.startsWith(FEEGA_FOLDER)) : [];
  } catch {
    return [];
  }
};

const targetsOf = (tool: ToolView): string[] => [
  ...(tool.paths ?? []),
  ...tool.diffs.map((diff) => diff.path),
  ...PATH_INPUTS.map((key) => tool.input?.[key]).filter((value): value is string => typeof value === 'string')
];

export function importSeal() {
  const sealed = new Set<string>();

  const writtenBy = (tool: ToolView, file: string): boolean => {
    if (tool.command !== undefined) {
      return WRITING_COMMAND.test(tool.command) && (tool.command.includes(file) || tool.command.includes(basename(file)));
    }

    return targetsOf(tool).some((target) => target === file || target.endsWith(`/${file}`));
  };

  return {
    heard: (text: string) => filesOf(text).forEach((file) => sealed.add(file)),
    reset: () => sealed.clear(),
    touched: (tool: ToolView): string[] => (classOf(tool) === ActionClass.Read ? [] : [...sealed].filter((file) => writtenBy(tool, file)))
  };
}
