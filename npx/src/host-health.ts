import type { ServerWatch } from '../../inspect/src/host/editor-server';
import { HEALTH_HOST_ENV, HealthEvent, healthLine, traceOf } from '../../inspect/src/host/health-line';
import { stallWatch } from '../../inspect/src/host/stall-watch';

const ON = '1';

type Ports = { env: NodeJS.ProcessEnv; print: (line: string) => void; complain: (line: string) => void; events: Pick<NodeJS.Process, 'on'> };

const readable = (reason: unknown) => (reason instanceof Error ? (reason.stack ?? reason.message) : String(reason));

export function hostHealth({ env, print, complain, events }: Ports): ServerWatch {
  const tell = (event: HealthEvent, data: unknown) => void (env[HEALTH_HOST_ENV] === ON && print(healthLine({ event, data })));

  events.on('unhandledRejection', (reason) => {
    complain(`feega: something failed in the background: ${readable(reason)}`);
    tell(HealthEvent.Rejected, traceOf(reason));
  });
  events.on('uncaughtExceptionMonitor', (error) => tell(HealthEvent.Crashed, traceOf(error)));
  stallWatch((ms) => tell(HealthEvent.Stalled, { ms }));

  return {
    failed: (message, error) => {
      complain(`feega: "${message}" failed: ${readable(error)}`);
      tell(HealthEvent.HandlerFailed, { message, ...traceOf(error) });
    },
    socketClosed: (code) => tell(HealthEvent.SocketClosed, { code })
  };
}
