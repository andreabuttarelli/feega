import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SOURCE = /\.(ts|tsx)$/;
const TESTS = /\.test\.(ts|tsx)$/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === 'node_modules' || name === 'ios') {
      return [];
    }

    return statSync(path).isDirectory() ? sources(path) : [path];
  });
}

const files = [...sources(join(ROOT, 'src')), ...sources(join(ROOT, 'app'))].filter((path) => SOURCE.test(path) && !TESTS.test(path));
const using = (needle: string) => files.filter((path) => readFileSync(path, 'utf8').includes(needle)).map((path) => path.replace(`${ROOT}/`, ''));

describe('a Cloud machine starts only from a tap', () => {
  it('reaches the start call from one hook and nowhere else', () => {
    expect(using('openCloud(')).toEqual(['src/cloud/open.ts', 'src/cloud/use-open.ts', 'src/cloud/use-wake.ts'].sort());
  });

  it('starts one from a chat only when a message is sent or sent again', () => {
    const hook = readFileSync(join(ROOT, 'src/cloud/use-wake.ts'), 'utf8');

    expect(using('wake.send(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(using('wake.retry(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(hook).not.toMatch(/wake\.(send|retry)\(/);
  });

  it('moves a chat to a project only when the person picks it or tries again', () => {
    const view = readFileSync(join(ROOT, 'src/ui/ThreadView.tsx'), 'utf8');
    const starts = view.split('\n').filter((line) => line.includes('move.to(') || line.includes('move.retry'));

    expect(using('startThere(')).toEqual(['src/ui/use-move.ts']);
    expect(using('useMove<QueuedSend>(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(starts.map((line) => line.trim())).toEqual(['move.to(name);', 'move.to(name);', expect.stringMatching(/onPress=\{move\.retry\}/)]);
    expect(view.split('\n').filter((line) => line.includes('goTo(name)')).every((line) => line.includes('onPick='))).toBe(true);
  });

  it('opens a project machine only from a project or repository press', () => {
    expect(using('useOpenProject(').sort()).toEqual(['app/(tabs)/projects.tsx', 'src/ui/tablet/StartScreen.tsx', 'src/ui/use-open-project.tsx']);
  });

  it('calls the hook from a press handler, never from an effect', () => {
    const calls = readFileSync(join(ROOT, 'src/ui/use-open-project.tsx'), 'utf8').split('\n').filter((line) => line.includes('tapProject('));

    expect(calls).toHaveLength(1);
    expect(using('tapProject(')).toEqual(['src/ui/use-open-project.tsx']);
    expect(using('useOpenCloud').sort()).toEqual(['app/editor.tsx', 'src/cloud/use-open.ts']);
    expect(readFileSync(join(ROOT, 'app/editor.tsx'), 'utf8')).toContain('tap ? openAgain() : leave()');
  });

  it('opens again from the editor only for the project the person tapped, at most once by itself', () => {
    const editor = readFileSync(join(ROOT, 'app/editor.tsx'), 'utf8');
    const starts = editor.split('\n').filter((line) => line.includes('openProject.current('));

    expect(starts).toHaveLength(1);
    expect(editor.match(/reopened\.current = true/g)).toHaveLength(2);
    expect(editor).toContain('!reopened.current');
    expect(editor).toMatch(/ready: \(\) => \{\s+reopened\.current = false;/);
  });

  it('does not start from the hook itself on mount', () => {
    const hook = readFileSync(join(ROOT, 'src/cloud/use-open.ts'), 'utf8');
    const effects = hook.match(/useEffect\(\(\) => \{[\s\S]*?\}, \[[^\]]*\]\)/g) ?? [];

    expect(effects.every((effect) => !effect.includes('openCloud') && !effect.includes('open('))).toBe(true);
  });
});
