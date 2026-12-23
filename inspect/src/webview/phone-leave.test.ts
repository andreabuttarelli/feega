import { describe, expect, it } from 'vitest';
import { LEAVE_MESSAGE, PROJECTS_URL, leaveProject, type Leaving } from './phone-leave';

const envOf = (own: Partial<Leaving> = {}) => {
  const said: { to: string; message: unknown }[] = [];
  const env: Leaving = {
    native: undefined,
    embedder: null,
    assign: (url) => void said.push({ to: 'site', message: url }),
    ...own
  };

  return { env, said };
};

describe('leaveProject', () => {
  it('in the phone app it tells the app', () => {
    const { env, said } = envOf({ native: { postMessage: (text) => void said.push({ to: 'app', message: JSON.parse(text) }) } });
    leaveProject(env);

    expect(said).toEqual([{ to: 'app', message: LEAVE_MESSAGE }]);
  });

  it('inside the site it tells the page around it', () => {
    const { env, said } = envOf({ embedder: { postMessage: (message) => void said.push({ to: 'site-frame', message }) } });
    leaveProject(env);

    expect(said).toEqual([{ to: 'site-frame', message: LEAVE_MESSAGE }]);
  });

  it('alone in a browser it goes to the projects on the site', () => {
    const { env, said } = envOf();
    leaveProject(env);

    expect(said).toEqual([{ to: 'site', message: PROJECTS_URL }]);
  });
});
