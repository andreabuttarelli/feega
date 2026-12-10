export enum Waited {
  SignedIn = 'signed-in',
  GaveUp = 'gave-up'
}

type Waiting = { signedIn: () => Promise<boolean>; sleep: (ms: number) => Promise<void>; everyMs: number; attempts: number };

export async function untilSignedIn({ signedIn, sleep, everyMs, attempts }: Waiting): Promise<Waited> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (await signedIn().catch(() => false)) {
      return Waited.SignedIn;
    }

    await sleep(everyMs);
  }

  return Waited.GaveUp;
}
