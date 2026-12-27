import { STACKS } from '../../../../cli/lib/scaffold/stacks';
import { TEMPLATES } from '../../../../cli/lib/scaffold/templates';

const listed = (rows: object) => Object.keys(rows).join(', ');

export const NO_APP_NOTE = [
  'This folder has no app yet. Boards and graphic frames work without one, so make an app only when the user asks for one.',
  'Make it in this folder itself, not in a folder below. What the user names always wins: the stack, the libraries, a template or none. When they name nothing, you decide, without asking.',
  `You can write it from zero with any stack, or start from a template with feega_template_start (templates: ${listed(TEMPLATES)}; stacks: ${listed(STACKS)}).`,
  'Install the packages, but leave no dev server running: Feega starts the app and shows its pages when it answers.'
].join('\n');
