export enum Start {
  Go = 'go',
  Ask = 'ask',
  Wait = 'wait'
}

type Reach = { connected: boolean; online: boolean; ready: boolean; agent: boolean };

export const startOf = ({ connected, online, ready, agent }: Reach): Start => {
  if (!connected || !online) {
    return Start.Ask;
  }

  if (!ready) {
    return Start.Wait;
  }

  return agent ? Start.Go : Start.Ask;
};
