export enum PageStateChoice {
  Default = 'default',
  SignedIn = 'signed-in',
  SignedOut = 'signed-out',
  Loading = 'loading',
  Empty = 'empty',
  Error = 'error',
  NotFound = 'not-found'
}

export enum Way {
  Force = 'force',
  Visit = 'visit'
}

export const NOT_FOUND_ROUTE = '/__feega-not-found';

export const STATE_CHOICES: { id: PageStateChoice; label: string; way: Way }[] = [
  { id: PageStateChoice.Default, label: 'Default', way: Way.Force },
  { id: PageStateChoice.SignedIn, label: 'Signed in', way: Way.Force },
  { id: PageStateChoice.SignedOut, label: 'Signed out', way: Way.Force },
  { id: PageStateChoice.Loading, label: 'Loading', way: Way.Force },
  { id: PageStateChoice.Empty, label: 'Empty', way: Way.Force },
  { id: PageStateChoice.Error, label: 'Error', way: Way.Force },
  { id: PageStateChoice.NotFound, label: 'Not found page', way: Way.Visit }
];

export const wayOf = (id: PageStateChoice): Way => STATE_CHOICES.find((choice) => choice.id === id)!.way;

export const labelOf = (id: PageStateChoice): string => STATE_CHOICES.find((choice) => choice.id === id)!.label;
