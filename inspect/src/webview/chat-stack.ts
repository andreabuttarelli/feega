export const ChatZ = { Docked: 43, Window: 44, Floating: 45, Over: 49 } as const;

export const floatingZ = (rank: number): number => Math.min(ChatZ.Floating + rank, ChatZ.Over - 1);
