export enum Phase {
  Idle = 'idle',
  Sending = 'sending',
  Sent = 'sent',
  Wait = 'wait',
  Failed = 'failed'
}

export const RESULT_PHASE: Record<string, Phase> = { sent: Phase.Sent, wait: Phase.Wait, proven: Phase.Sent };

export const PHASE_KEY: Record<Phase, string> = {
  [Phase.Idle]: 'app.confirmResend',
  [Phase.Sending]: 'app.confirmSending',
  [Phase.Sent]: 'app.confirmSent',
  [Phase.Wait]: 'app.confirmWait',
  [Phase.Failed]: 'app.confirmFailed'
};
