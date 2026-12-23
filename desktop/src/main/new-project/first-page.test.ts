import { describe, expect, it } from 'vitest';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { looksFor } from '../../../../packages/home-ui/src/new-project/scripted';
import { firstPagePrompt } from './first-page';

const request = { text: 'un sito per il mio ristorante', kind: 'site' } as never;

describe('firstPagePrompt', () => {
  it('asks for a closing message a person who does not code can read', () => {
    const prompt = firstPagePrompt(Stack.Next, looksFor(request.text, 0)[0], request);

    expect(prompt).toMatch(/does not code/i);
    expect(prompt).toMatch(/what you made, what is still missing, and one next step/i);
    expect(prompt).toMatch(/same language as the request/i);
    expect(prompt).toMatch(/never mention tests, tokens, files, paths, screenshots, tools or reviewers/i);
    expect(prompt).toMatch(/fix small problems[^.]*before you finish, without asking/i);
  });
});
