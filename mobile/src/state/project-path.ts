export const relativeTo = (cwd: string | undefined, text: string): string => {
  if (!cwd) {
    return text;
  }

  return text.split(`${cwd.replace(/\/$/, '')}/`).join('');
};
