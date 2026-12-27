import { Decision, type Decided, type PhoneApp } from './apps';

export type PickPorts = { enter: (app?: string) => void; ask: (apps: PhoneApp[], last: string | null) => void };

export function afterList(decided: Decided, ports: PickPorts): void {
  if (decided.kind === Decision.Ask) {
    ports.ask(decided.apps, decided.last);

    return;
  }

  ports.enter();
}

export function afterSheet(app: string | null, ports: PickPorts): void {
  if (app === null) {
    return;
  }

  ports.enter(app);
}
