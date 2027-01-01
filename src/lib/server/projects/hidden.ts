type Owned = { personal_of?: string | null };

export const isHidden = (row: Owned, userId: string): boolean => Boolean(row.personal_of) && row.personal_of !== userId;
