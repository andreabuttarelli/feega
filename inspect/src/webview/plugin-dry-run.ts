import { createPluginHost, type EditorPort, type Sandbox } from '@feega/plugin-api/host';
import { Point, type Manifest } from '@feega/plugin-api/manifest';
import { Control, HandlePhase, NoticeLevel, type DryRunReport, type Selection, type UiNode } from '@feega/plugin-api/protocol';

const SETTLE_MS = 150;
const HANDLE_STEP = 12;
const FAILURES = new Set<NoticeLevel>([NoticeLevel.Error, NoticeLevel.Stopped]);

export const FAKE_SELECTION: Selection = {
  source: { file: 'src/App.svelte', line: 12, col: 3 },
  component: null,
  tag: 'section',
  name: 'section',
  classes: 'hero',
  rect: { x: 40, y: 40, width: 640, height: 360 },
  styles: { 'border-radius': '8px', color: 'rgb(20, 20, 20)', 'background-color': 'rgb(255, 255, 255)', 'font-size': '16px' },
  attributes: [{ name: 'class', value: 'hero' }]
};

const FAKE_SOURCE = '<section class="hero">\n  <h1>Title</h1>\n  <p>Text</p>\n</section>\n';

const EXERCISED: Record<Control, (node: UiNode) => string | number | boolean | null> = {
  [Control.Slider]: (node) => (node.type === Control.Slider ? node.min + (node.max - node.min) / 2 : null),
  [Control.Number]: (node) => (node.type === Control.Number ? Math.min(node.max, node.min + node.step) : null),
  [Control.Colour]: () => '#ff6a00',
  [Control.Toggle]: (node) => (node.type === Control.Toggle ? !node.value : null),
  [Control.Select]: (node) => (node.type === Control.Select ? (node.options.at(-1)?.value ?? null) : null),
  [Control.Button]: () => true,
  [Control.List]: (node) => (node.type === Control.List ? (node.items[0]?.id ?? null) : null),
  [Control.Search]: () => 'test',
  [Control.Grid]: (node) => (node.type === Control.Grid ? (node.items[0]?.id ?? null) : null),
  [Control.Note]: () => null
};

export type DryRunDeps = { sandbox: (onNotice: (level: NoticeLevel, text: string) => void) => Sandbox; wait?: (ms: number) => Promise<void> };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function dryRun({ sandbox, wait = sleep }: DryRunDeps, manifest: Manifest, code: string): Promise<DryRunReport> {
  const report: DryRunReport = { problems: [], proposals: [], sections: [], handles: 0, notified: [], console: [] };
  const editor: EditorPort = {
    selection: () => FAKE_SELECTION,
    project: async () => ({ typescript: false, publicDir: 'public', packages: {} }),
    sourceText: async () => FAKE_SOURCE,
    propose: async (proposal) => (report.proposals.push({ label: proposal.label, kinds: proposal.ops.map((op) => op.kind) }), { ok: true }),
    preview: () => undefined,
    fetch: async () => {
      throw new Error('the dry run does not reach the network');
    },
    pickFile: async () => null,
    notify: (text) => report.notified.push(text)
  };
  const host = createPluginHost({
    sandbox: (id, source) => sandbox((level, text) => (report.console.push({ level, text }), FAILURES.has(level) && report.problems.push(text)))(id, source),
    editor
  });
  const loaded = host.load(manifest, code);
  if (!loaded.ok) {
    return { ...report, problems: [loaded.reason] };
  }
  const settle = () => wait(SETTLE_MS);
  const entries = (point: Point) => host.contributions(point).map((one) => one.entry.id);

  await settle();
  host.selectionChanged(FAKE_SELECTION);
  await settle();

  for (const point of [Point.RightBar, Point.Popover]) {
    for (const contribution of entries(point)) {
      const tree = host.ui(manifest.id, contribution);
      report.sections.push({ contribution, controls: tree.map((node) => node.type) });
      for (const node of tree) {
        const value = 'id' in node ? EXERCISED[node.type](node) : null;
        if (value === null) {
          continue;
        }
        host.control(manifest.id, contribution, node.id, value, false);
        await settle();
      }
    }
  }
  for (const command of entries(Point.Command)) {
    host.command(manifest.id, command);
    await settle();
  }
  for (const item of entries(Point.AddMenu)) {
    host.menu(manifest.id, item, FAKE_SELECTION.source);
    await settle();
  }
  for (const overlay of entries(Point.Overlay)) {
    const [first] = host.handles(manifest.id, overlay);
    report.handles += host.handles(manifest.id, overlay).length;
    if (!first) {
      continue;
    }
    for (const [phase, offset] of [[HandlePhase.Press, 0], [HandlePhase.Move, HANDLE_STEP], [HandlePhase.Release, HANDLE_STEP]] as const) {
      host.handle(manifest.id, overlay, first.id, phase, first.x + offset, first.y + offset);
      await settle();
    }
  }
  const unrendered = (manifest.contributions[Point.RightBar] ?? []).map((entry) => entry.id).filter((id) => !report.sections.some((section) => section.contribution === id && section.controls.length > 0));
  report.problems.length === 0 && report.problems.push(...unrendered.map((id) => `the rightBar section ${id} drew no controls for the fake selection`));
  host.unload(manifest.id);
  return report;
}
