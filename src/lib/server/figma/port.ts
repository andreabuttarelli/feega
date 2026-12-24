export type FigmaConnection = { connectedBy: string };

export class FigmaPortError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter?: number
  ) {
    super(message);
  }
}

export type FigmaPort = {
  connection: (orgId: string) => Promise<FigmaConnection | null>;
  startConnect: (orgId: string, connectedBy: string) => Promise<{ redirectUrl: string }>;
  disconnect: (orgId: string) => Promise<void>;
  outline: (orgId: string, fileKey: string) => Promise<unknown>;
  nodes: (orgId: string, fileKey: string, ids: string[]) => Promise<unknown>;
  localVariables: (orgId: string, fileKey: string) => Promise<unknown>;
  imageUrls: (orgId: string, fileKey: string) => Promise<unknown>;
  projectFiles: (orgId: string, projectId: string) => Promise<unknown>;
  framePictures: (orgId: string, fileKey: string, ids: string[]) => Promise<unknown>;
};
