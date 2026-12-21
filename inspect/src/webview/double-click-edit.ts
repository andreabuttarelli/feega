export enum DoubleClick {
  Page = 'page',
  Overview = 'overview'
}

export enum Outcome {
  Editing = 'editing',
  Selected = 'selected',
  Opened = 'opened'
}

export type DoubleClickPorts = {
  target: DoubleClick;
  select: () => void;
  choose: () => Promise<boolean>;
  settle: () => Promise<void>;
  edit: () => void;
  open: () => void;
};

const ASKS = 2;

async function found(choose: () => Promise<boolean>): Promise<boolean> {
  for (let ask = 0; ask < ASKS; ask++) {
    if (await choose()) {
      return true;
    }
  }

  return false;
}

export async function afterDoubleClick(ports: DoubleClickPorts): Promise<Outcome> {
  ports.select();
  if (!(await found(ports.choose))) {
    ports.open();
    return Outcome.Opened;
  }
  if (ports.target === DoubleClick.Overview) {
    return Outcome.Selected;
  }

  await ports.settle();
  ports.edit();

  return Outcome.Editing;
}
