import type { BuildLine, BuildPlan, BuildResult, Builder, DetectedAgent, Look, LookMaker, LookRequest, MakerEvent } from '../../../../packages/home-ui/src/new-project/model';
import { Channel } from '../types';

import type { NewProjectPush } from '../../../../inspect/src/webview/home/product/new-project-ports';

export type { NewProjectPush };

export type NewProjectDeps = {
  maker: LookMaker;
  builder: Builder;
  agents: () => DetectedAgent[];
  push: (message: NewProjectPush) => void;
};

type Handle = (channel: Channel, handler: (event: unknown, ...args: never[]) => unknown) => void;

export function registerNewProject(handle: Handle, { maker, builder, agents, push }: NewProjectDeps) {
  const running = new Map<number, AbortController>();

  const within = async <T>(id: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> => {
    const control = new AbortController();
    running.set(id, control);

    try {
      return await work(control.signal);
    } finally {
      running.delete(id);
      push({ id, event: { kind: 'end' } });
    }
  };

  handle(Channel.NewProjectAgents, () => agents());
  handle(Channel.NewProjectMake, (_event, id: number, request: LookRequest, round: number, slots: number[]) =>
    within(id, (signal) => maker.make(request, round, slots, (event) => push({ id, event }), signal))
  );
  handle(Channel.NewProjectChange, (_event, id: number, look: Look, words: string, slot: number) =>
    within(id, (signal) => maker.change(look, words, slot, (event) => push({ id, event }), signal))
  );
  handle(Channel.NewProjectBuild, (_event, id: number, plan: BuildPlan): Promise<BuildResult> =>
    within(id, (signal) => builder.build(plan, (line) => push({ id, event: { kind: 'line', line } }), signal))
  );
  handle(Channel.NewProjectCancel, (_event, id: number) => running.get(id)?.abort());
}
