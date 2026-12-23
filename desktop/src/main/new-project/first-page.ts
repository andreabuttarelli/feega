import { STACKS, type Stack } from '../../../../cli/lib/scaffold/stacks';
import type { Look, LookRequest } from '../../../../packages/home-ui/src/new-project/model';
import { styleSheetOf, tokenList } from './design-files';

const CLOSING = 'The person who reads your final message does not code. Write it in the same language as the request, in plain words: what you made, what is still missing, and one next step. Fix small problems such as tap targets that are too small before you finish, without asking. Never mention tests, tokens, files, paths, screenshots, tools or reviewers.';

const DEVICES = 'It must work on a desktop window and on a phone width.';

export const firstPagePrompt = (stack: Stack, look: Look, request: LookRequest): string => {
  const tokens = Object.entries(tokenList(stack, look)).map(([name, value]) => `${name}: ${value}`);
  const copy = [`Headline: ${look.headline}`, `Lede: ${look.lede}`, `Button: ${look.button}`, `Section: ${look.section}`, ...look.items.map((item) => `${item.title}. ${item.line}`)];

  return [
    `This new project is: ${request.text}.`,
    `${STACKS[stack].page} already holds the page the person chose: keep its structure and components, and extend it so it fits the request. ${DEVICES}`,
    `The design system "${look.name}" is already in ${styleSheetOf(stack)} as CSS custom properties. Use only these tokens for colour, font and radius, never a literal value:`,
    tokens.join('\n'),
    `Copy now on the page, rewrite it for the request:\n${copy.join('\n')}`,
    CLOSING
  ].join('\n\n');
};
