export enum ChatPlace {
  Computer = 'computer',
  Cloud = 'cloud'
}

export type ChatAddress = { at: ChatPlace; host: string; project: string | null; chat: string };
