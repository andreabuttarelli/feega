export enum Next {
  Waiting = 'waiting',
  Chats = 'chats',
  Connect = 'connect'
}

type Facts = { projects: number | null | undefined; machines: number };

export const nextOf = ({ projects, machines }: Facts): Next => {
  if (machines > 0) {
    return Next.Chats;
  }

  if (projects === undefined) {
    return Next.Waiting;
  }

  return projects === 0 ? Next.Connect : Next.Chats;
};
