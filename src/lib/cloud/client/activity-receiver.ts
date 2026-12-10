import { ACTIVITY_SIGNAL } from '../../../../inspect/src/webview/activity';

type Deps = { origin: string; frame: () => unknown; report: () => void };

export function activityReceiver({ origin, frame, report }: Deps): (event: MessageEvent) => void {
  return (event) => {
    const signal = (event.data as { feega?: string } | null)?.feega;
    if (event.origin !== origin || event.source !== frame() || signal !== ACTIVITY_SIGNAL) {
      return;
    }

    report();
  };
}
