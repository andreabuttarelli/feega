type Identity = { hostId: string; hostKey: string; label: string };

export const sameHost = (a: Identity, b: Identity): boolean => a.hostId === b.hostId || a.hostKey === b.hostKey;
