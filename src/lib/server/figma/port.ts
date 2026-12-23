export type FigmaConnection = { connectedBy: string };

export class FigmaPortError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export type FigmaPort = {
  connection: (orgId: string) => Promise<FigmaConnection | null>;
  startConnect: (orgId: string, connectedBy: string) => Promise<{ redirectUrl: string }>;
  disconnect: (orgId: string) => Promise<void>;
  extractStyles: (orgId: string, fileKey: string) => Promise<unknown>;
  localVariables: (orgId: string, fileKey: string) => Promise<unknown>;
  file: (orgId: string, fileKey: string) => Promise<unknown>;
  imageUrls: (orgId: string, fileKey: string) => Promise<unknown>;
};
