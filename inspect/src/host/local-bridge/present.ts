import type { CanvasShotAsk, CanvasShotReply } from '../../agents/canvas-shot';
import { previewAsk, previewName, previewSpecOf } from '../../agents/preview';
import { Outcome, ShowAction, type ShowStep, type StepResult } from '../../agents/show-steps';

export type PresentDeps = { shot: (ask: CanvasShotAsk) => Promise<CanvasShotReply>; write: (name: string, base64: string) => Promise<string>; now: () => number };

const BLANK_PNG = 'iVBORw0KGgo=';

const PNG_PREFIX = 'data:image/png;base64,';
const NO_PICTURE = 'Only a page or a board, or one frame of a board, can be shown in the chat. Give kind page or board and its target.';
const NOT_DRAWN = 'The picture could not be drawn.';

async function present(step: ShowStep, { shot, write, now }: PresentDeps): Promise<StepResult> {
  const spec = previewSpecOf(step);
  if (!spec) {
    return { action: ShowAction.Present, outcome: Outcome.NotPossible, note: NO_PICTURE };
  }
  const reply = await shot(previewAsk(spec));
  const name = previewName(spec, now());
  if (!reply.png) {
    const path = await write(name, BLANK_PNG);

    return { action: ShowAction.Present, outcome: Outcome.NotPossible, path, note: `${reply.note ?? NOT_DRAWN} The chat will say it could not draw this if you write this path in your message: ${path}` };
  }
  const path = await write(name, reply.png.startsWith(PNG_PREFIX) ? reply.png.slice(PNG_PREFIX.length) : reply.png);

  return { action: ShowAction.Present, outcome: Outcome.Done, path, note: `Write this path in your message, the chat shows the picture: ${path}` };
}

export async function presentSteps(steps: ShowStep[], deps: PresentDeps): Promise<StepResult[]> {
  const results: StepResult[] = [];
  for (const step of steps) {
    results.push(await present(step, deps));
  }

  return results;
}
