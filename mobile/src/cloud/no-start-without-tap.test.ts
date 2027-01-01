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
  it('reaches the start call from the hooks and the accounts sheet, nowhere else', () => {
    expect(using('openCloud(').sort()).toEqual(['src/cloud/open.ts', 'src/cloud/use-open.ts', 'src/cloud/use-wake.ts', 'src/ui/AccountsSheet.tsx']);
  });

  it('shows the accounts sheet only after its row is pressed', () => {
    const home = readFileSync(join(ROOT, 'app/(tabs)/index.tsx'), 'utf8');
    const settings = readFileSync(join(ROOT, 'app/settings.tsx'), 'utf8');
    const thread = readFileSync(join(ROOT, 'src/ui/ThreadView.tsx'), 'utf8');

    expect(using('<AccountsSheet').sort()).toEqual(['app/(tabs)/index.tsx', 'app/settings.tsx', 'src/ui/ThreadView.tsx']);
    expect(home).toContain('[connecting, setConnecting] = useState<string | null>(null)');
    expect(home).toContain('onConnect={(agent) => (setPickingCloud(false), setTimeout(() => setConnecting(agent), SHEET_SETTLE_MS))}');
    expect(home).toMatch(/\{connecting && own\.space \? <AccountsSheet/);
    expect(settings).toContain('[accounts, setAccounts] = useState(false)');
    expect(settings).toContain('onPress={() => setAccounts(true)}');
    expect(settings).toMatch(/\{accounts && space \? <AccountsSheet/);
    expect(thread).toContain('[connecting, setConnecting] = useState<string | null>(null)');
    expect(thread).toContain('onConnect={(agent) => (setPickingCloud(false), setTimeout(() => setConnecting(agent), SHEET_SETTLE_MS))}');
    expect(thread).toMatch(/\{connecting && ownSpace \? <AccountsSheet/);
  });

  it('starts one from a chat only when a message is sent or sent again', () => {
    const hook = readFileSync(join(ROOT, 'src/cloud/use-wake.ts'), 'utf8');

    expect(using('wake.send(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(using('wake.retry(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(hook).not.toMatch(/wake\.(send|retry)\(/);
  });

  it('opens another project for a chat only with a sent message', () => {
    const view = readFileSync(join(ROOT, 'src/ui/ThreadView.tsx'), 'utf8');

    expect(using('startThere(')).toEqual(['src/ui/use-move.ts']);
    expect(using('useMove<Moving>(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(using('move.holdOrSend(')).toEqual(['src/ui/ThreadView.tsx']);
    expect(view.indexOf('move.holdOrSend(')).toBeGreaterThan(view.indexOf('const deliver = async'));
    expect(view.indexOf('move.holdOrSend(')).toBeLessThan(view.indexOf('const unqueue ='));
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
