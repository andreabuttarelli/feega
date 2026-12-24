import { Device, editorReady, seenAfter, shot, visit, watchOpening } from './browser';
import { lostAfterReopen, problemsOf, runEdits, Pointer, type Source } from './edit-kit';
import { DESKTOP_EDITS } from './edit-table';
import { PHONE_EDITS } from './edit-table-phone';
import { boxNamed, exec } from './machines';
import { resetProject, stopViaProduct } from './project';
import { sandboxOf, type Stage, type Step } from './stage';
import { fail } from './steps';

const SOURCE_DIRS = 'src index.html';

export const machineSource = (stage: Stage): Source => ({
  count: async (pattern) => {
    const row = sandboxOf(stage.projectId) ?? fail('no sandbox row');
    const box = (await boxNamed(row.providerName)) ?? fail('no machine');
    const found = await exec(box.id, `cd /vercel/app && grep -rhoE '${pattern}' ${SOURCE_DIRS} | wc -l`);

    return Number(found.stdout.trim());
  }
});

type Kind = { device: Device; pointer: Pointer; edits: typeof DESKTOP_EDITS; label: string };

const KINDS: Kind[] = [
  { device: Device.Desktop, pointer: Pointer.Mouse, edits: DESKTOP_EDITS, label: 'desktop' },
  { device: Device.Phone, pointer: Pointer.Touch, edits: PHONE_EDITS, label: 'phone' }
];

async function oneKind(stage: Stage, kind: Kind): Promise<string[]> {
  await resetProject(stage);
  const source = machineSource(stage);
  const person = await visit(kind.device, stage.api.cookies);
  let outcomes;
  try {
    const opening = await watchOpening(person.page, stage.projectId);
    await seenAfter(person.page, opening.startedMs);
    await editorReady(person.page);
    outcomes = await runEdits(person.page, kind.pointer, source, kind.edits);
    await shot(person.page, `j17-${kind.label}`);
  } finally {
    await person.close();
  }

  await stopViaProduct(stage);
  const again = await visit(kind.device, stage.api.cookies);
  try {
    const opening = await watchOpening(again.page, stage.projectId);
    await seenAfter(again.page, opening.startedMs);
  } finally {
    await again.close();
  }

  const lost = await lostAfterReopen(source, kind.edits, outcomes);

  return [...problemsOf(outcomes).map((line) => `${kind.label}: ${line}`), ...lost.map((name) => `${kind.label}: ${name} lost after stop and reopen`)];
}

export const editMatrix: Step = async (stage) => {
  const problems: string[] = [];
  for (const kind of KINDS) {
    problems.push(...(await oneKind(stage, kind)));
  }
  problems.length === 0 || fail(problems.join('; '));

  return { note: `${KINDS.map((kind) => `${kind.edits.length} ${kind.label}`).join(' and ')} edits in the source, and still there after a stop and reopen`, shot: null };
};
