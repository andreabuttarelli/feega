import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MotionField, Trigger } from '@feega/live-edit/framer-motion';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const BUTTON = `const buttonVariants = cva('a', { variants: { variant: { default: 'x', outline: 'y' } }, defaultVariants: { variant: 'default' } });
export function Button(props) { return <button {...props} />; }
`;

const PAGE = `import { Button } from '@/components/ui/button';

export default function Page() {
  return (
    <main>
      <Button variant="outline">Go</Button>
    </main>
  );
}
`;

const HERO = `export const Hero = () => <motion.h1 animate={{ opacity: 1 }}>Hi</motion.h1>;\n`;

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'feega-vm-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), '{}');
  writeFileSync(join(root, 'src/button.tsx'), BUTTON);
  writeFileSync(join(root, 'src/page.tsx'), PAGE);
  writeFileSync(join(root, 'src/hero.tsx'), HERO);
  const sent: ViewMessage[] = [];
  let deliver: (m: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => void sent.push(m),
    receive: (cb: (m: HostMessage) => unknown) => (deliver = cb),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined })
  } as unknown as Platform;
  inspectSession(platform, root);
  return { sent, deliver: (m: HostMessage) => deliver(m), file: (path: string) => readFileSync(join(root, path), 'utf8') };
}

const ask = { component: 'src/button.tsx', usage: 'src/page.tsx:5:5', which: { index: 0, count: 1 } };

describe('variants in the session', () => {
  it('answers a read with the axes and the literal on the instance', async () => {
    const { sent, deliver } = setup();

    await deliver({ kind: ToHost.ReadVariants, ask });

    expect(sent.find((m) => m.kind === ToView.Variants)).toMatchObject({ usage: ask.usage, values: { variant: 'outline' }, dynamic: [], axes: [{ prop: 'variant', default: 'default' }], editAt: { file: 'src/button.tsx', line: 1, col: 24 } });
  });

  it('writes the default back as no prop and answers with the new state', async () => {
    const { sent, deliver, file } = setup();

    await deliver({ kind: ToHost.ApplyProps, ask: { ...ask, set: {}, remove: ['variant'] } });

    expect(file('src/page.tsx')).toBe(PAGE.replace(' variant="outline"', ''));
    expect(sent.filter((m) => m.kind === ToView.Variants).at(-1)).toMatchObject({ values: {} });
  });
});

describe('motion in the session', () => {
  it('answers a read with the framer settings of the element', async () => {
    const { sent, deliver } = setup();

    await deliver({ kind: ToHost.ReadMotion, at: 'src/hero.tsx:1:27' });

    expect(sent.find((m) => m.kind === ToView.MotionProps)).toMatchObject({ framer: { trigger: Trigger.Load, duration: null } });
  });

  it('writes a duration and answers with it', async () => {
    const { sent, deliver, file } = setup();

    await deliver({ kind: ToHost.SetMotion, at: 'src/hero.tsx:1:27', field: MotionField.Duration, value: '0.7' });

    expect(file('src/hero.tsx')).toContain('transition={{ duration: 0.7 }}');
    expect(sent.filter((m) => m.kind === ToView.MotionProps).at(-1)).toMatchObject({ framer: { duration: 0.7 } });
  });
});
