import type { BuildLine, BuildPlan, BuildResult, Builder, DetectedAgent, Look, LookMaker, LookRequest, MakerEvent } from '../../../../packages/home-ui/src/new-project/model';
import { Channel } from '../types';
import type { BringAsk, Brought } from '../../../../inspect/src/webview/home/bring';

import type { NewProjectPush } from '../../../../inspect/src/webview/home/product/new-project-ports';

export type { NewProjectPush };

export type NewProjectDeps = {
  maker: LookMaker;
  builder: Builder;
  agents: () => DetectedAgent[];
  bring: (ask: BringAsk, onLine: (line: string) => void, signal: AbortSignal) => Promise<Brought>;
  push: (message: NewProjectPush, from: unknown) => void;
  freeFolder: (parent: string, text: string) => string;
};

type Handle = (channel: Channel, handler: (event: unknown, ...args: never[]) => unknown) => void;

export function registerNewProject(handle: Handle, { maker, builder, agents, bring, push, freeFolder }: NewProjectDeps) {
  const running = new Map<number, AbortController>();

  const within = async <T>(from: unknown, id: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    const control = new AbortController();
    running.set(id, control);

    try {
      return await work(control.signal);
    } finally {
      running.delete(id);
      push({ id, event: { kind: 'end' } }, from);
    }
  };

  handle(Channel.NewProjectFolder, (_event, parent: string, text: string) => freeFolder(parent, text));
  handle(Channel.NewProjectAgents, () => agents());
  handle(Channel.NewProjectMake, (from, id: number, request: LookRequest, round: number, slots: number[]) =>
    within(from, id, (signal) => maker.make(request, round, slots, (event) => push({ id, event }, from), signal))
  );
  handle(Channel.NewProjectChange, (from, id: number, look: Look, words: string, slot: number) =>
    within(from, id, (signal) => maker.change(look, words, slot, (event) => push({ id, event }, from), signal))
  );
  handle(Channel.NewProjectBuild, (from, id: number, plan: BuildPlan | BringAsk): Promise<BuildResult | Brought> =>
    within(from, id, (signal) => {
      const told = (line: BuildLine) => push({ id, event: { kind: 'line', line } }, from);

      return 'kind' in plan ? bring(plan, (detail) => told({ text: '', detail, step: 1, steps: 1 }), signal) : builder.build(plan, told, signal);
    })
  );
  handle(Channel.NewProjectCancel, (_event, id: number) => running.get(id)?.abort());
}
