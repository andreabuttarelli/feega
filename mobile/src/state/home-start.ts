export enum Start {
  Go = 'go',
  Ask = 'ask',
  Hold = 'hold',
  Wait = 'wait'
}

type Reach = { connected: boolean; online: boolean; ready: boolean; agent: boolean };

export const startOf = ({ connected, online, ready, agent }: Reach): Start => {
  if (!connected) {
    return Start.Ask;
  }

  if (!online) {
    return Start.Hold;
  }

  if (!ready) {
    return Start.Wait;
  }

  return agent ? Start.Go : Start.Ask;
};
