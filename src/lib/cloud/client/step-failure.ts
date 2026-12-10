const TAIL_LINES = 10;

type Command = { step: string; command: string; code: number; output: string };

export const lastLines = (output: string, lines = TAIL_LINES) => output.trimEnd().split('\n').slice(-lines).join('\n');

export class StepFailure extends Error {
  constructor(
    readonly step: string,
    message: string
  ) {
    super(message);
    this.name = 'StepFailure';
  }
}

export const commandFailure = ({ step, command, code, output }: Command) => (code === 0 ? null : new StepFailure(step, `${command} exited with ${code}\n${lastLines(output)}`));
