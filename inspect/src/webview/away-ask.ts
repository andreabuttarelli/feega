export type AwayPicture = { mimeType: string; data: string };

export type AwayAsk = { computer: string; project: string | null; text: string; images: AwayPicture[]; agent: string };
