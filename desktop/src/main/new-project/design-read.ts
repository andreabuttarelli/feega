import { CloudError, CloudFailure } from '../../../../inspect/src/host/cloud-api';
import type { FigmaApi } from '../../../../inspect/src/host/figma-import';
import type { DesignRead } from '../../../../packages/home-ui/src/new-project/design-importer';
import { ImportProblem } from '../../../../packages/home-ui/src/new-project/model';
import { Channel } from '../types';

const NOT_CONNECTED = 'not_connected';

export type ConnectAnswer = { kind: 'opened' } | { kind: 'signed-out' } | { kind: 'failed' };

type Deps = { api: Pick<FigmaApi, 'tokens' | 'connect'>; openExternal: (url: string) => void };

const signedOut = (error: unknown) => error instanceof CloudError && error.failure === CloudFailure.NotSignedIn;

const problemOf = (error: unknown): ImportProblem => {
  if (signedOut(error)) {
    return ImportProblem.SignedOut;
  }

  return (error as Error).message === NOT_CONNECTED ? ImportProblem.NotConnected : ImportProblem.Unreadable;
};

export const designReader = ({ api, openExternal }: Deps) => ({
  read: async (file: string): Promise<DesignRead> => {
    try {
      return { kind: 'read', tokens: (await api.tokens(file)).tokens };
    } catch (error) {
      return { kind: 'problem', problem: problemOf(error) };
    }
  },
  connect: async (): Promise<ConnectAnswer> => {
    try {
      openExternal((await api.connect()).redirectUrl);

      return { kind: 'opened' };
    } catch (error) {
      return signedOut(error) ? { kind: 'signed-out' } : { kind: 'failed' };
    }
  }
});

type Handle = (channel: Channel, handler: (event: unknown, ...args: never[]) => unknown) => void;

export const registerDesignRead = (handle: Handle, deps: Deps) => {
  const reader = designReader(deps);
  handle(Channel.DesignRead, (_event, file: never) => reader.read(file));
  handle(Channel.DesignConnect, () => reader.connect());
};
