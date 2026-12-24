export const LEAVE_MESSAGE = { type: 'feega:leave-project' };
export const PROJECTS_URL = 'https://oh.feega.app/app';

export type Leaving = {
  native: { postMessage: (text: string) => void } | undefined;
  embedder: { postMessage: (message: unknown, origin: string) => void } | null;
  assign: (url: string) => void;
};

export function leaveProject({ native, embedder, assign }: Leaving) {
  if (native) {
    native.postMessage(JSON.stringify(LEAVE_MESSAGE));
    return;
  }
  if (embedder) {
    embedder.postMessage(LEAVE_MESSAGE, '*');
    return;
  }
  assign(PROJECTS_URL);
}
