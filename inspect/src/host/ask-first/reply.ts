export enum Verdict {
  Yes = 'yes',
  No = 'no',
  Later = 'later',
  Other = 'other'
}

type Plain = Exclude<Verdict, Verdict.Other>;

const SAYINGS: Record<Plain, string[]> = {
  [Verdict.Yes]: ['yes', 'yep', 'yeah', 'y', 'sure', 'ok', 'okay', 'go', 'go ahead', 'do it', 'yes please', 'please do', 'sì', 'si', 'certo', 'vai', 'fallo', 'dai', 'va bene', 'ok vai'],
  [Verdict.No]: ['no', 'nope', 'nah', 'n', 'no thanks', 'no thank you', 'non farlo', 'no grazie', 'stop', 'cancel'],
  [Verdict.Later]: ['later', 'not now', 'dopo', 'più tardi', 'piu tardi', 'ora no', 'non ora']
};

const plain = (text: string): string => text.toLowerCase().replace(/[.!?,;:]+/g, ' ').replace(/\s+/g, ' ').trim();

export function verdictOf(text: string): Verdict {
  const said = plain(text);
  const found = (Object.keys(SAYINGS) as Plain[]).find((verdict) => SAYINGS[verdict].includes(said));

  return found ?? Verdict.Other;
}
