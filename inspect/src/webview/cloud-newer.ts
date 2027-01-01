import type { CloudNewerView } from '../host/cloud-newer';
import type { Line } from './NoticeLine.svelte';

export const CLOUD_NEWER_TEXT = 'Newer work is in Cloud and not on GitHub yet.';

export type CloudNewerActions = {
  onopen: (url: string) => void;
  ondismiss: () => void;
};

export function cloudNewerLine(view: CloudNewerView, actions: CloudNewerActions): Line {
  return {
    id: `cloud-newer:${view.rev}`,
    text: CLOUD_NEWER_TEXT,
    sticky: true,
    label: 'Open in Cloud',
    run: () => actions.onopen(view.url),
    close: actions.ondismiss,
    other: { label: 'Dismiss', run: actions.ondismiss }
  };
}
