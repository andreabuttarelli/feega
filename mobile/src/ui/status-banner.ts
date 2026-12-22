export enum Banner {
  Demo = 'demo',
  Computer = 'computer',
  None = 'none'
}

type Linked = { label: string; online: boolean };

export type Status = { banner: Banner; label: string; online: boolean };

export function statusOf(input: { connected: boolean; demo: boolean; linked: Linked[] }): Status {
  const first = input.linked[0];
  if (input.connected && first) {
    return { banner: Banner.Computer, label: first.label, online: first.online };
  }

  if (input.demo) {
    return { banner: Banner.Demo, label: 'Demo', online: false };
  }

  return { banner: Banner.None, label: '', online: false };
}
