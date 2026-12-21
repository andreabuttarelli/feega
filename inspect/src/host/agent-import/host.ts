import { ToView, type ViewMessage } from '../../messages';
import { agentImports, type AgentImports } from './imports';

export type ImportState = { ignored: string[]; asked: boolean };

export type ImportHostDeps = {
  root: () => string;
  home: string;
  installed: () => string[];
  fallback: () => string;
  state: { load: () => ImportState; save: (state: ImportState) => unknown };
  post: (message: ViewMessage) => unknown;
  sendDefs: () => Promise<void>;
};

export const NO_STATE: ImportState = { ignored: [], asked: false };

export type ImportHost = {
  show: () => Promise<void>;
  add: (refs: string[]) => Promise<void>;
  ignore: (refs: string[]) => Promise<void>;
  restore: (refs: string[]) => Promise<void>;
  answered: () => Promise<void>;
  rescan: () => Promise<void>;
  changed: () => Promise<void>;
};

export function agentImportHost(deps: ImportHostDeps): ImportHost {
  const imports = (): AgentImports =>
    agentImports({
      root: deps.root(),
      home: deps.home,
      installed: deps.installed,
      fallback: deps.fallback,
      ignored: { load: () => deps.state.load().ignored, save: async (ignored) => void (await deps.state.save({ ...deps.state.load(), ignored })) }
    });

  const show = async () => void deps.post({ kind: ToView.AgentsFound, found: await imports().found(), ignored: await imports().ignored(), asked: deps.state.load().asked });

  const answered = async () => {
    await deps.state.save({ ...deps.state.load(), asked: true });
    await show();
  };

  return {
    show,
    answered,
    async add(refs) {
      await imports().add(refs);
      await deps.sendDefs();
      await answered();
    },
    async ignore(refs) {
      await imports().ignore(refs);
      await answered();
    },
    async restore(refs) {
      await imports().restore(refs);
      await show();
    },
    async rescan() {
      await deps.state.save(NO_STATE);
      await show();
    },
    async changed() {
      if (await imports().sync()) {
        await deps.sendDefs();
      }
      await show();
    }
  };
}
