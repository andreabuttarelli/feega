export enum ArtifactPlace {
  Outside = 'outside',
  Project = 'project'
}

const note = (where: string): string =>
  `When you create an image, screenshot, video, HTML page or Markdown file, write its absolute path in your message: Feega shows it inline in the chat. Save it in ${where}, never in /tmp, so it stays out of the repository and survives. A Markdown file also opens as a tab: call feega_show with kind document and its path in target.`;

export const artifactNote = (folder: string, place: ArtifactPlace): string =>
  place === ArtifactPlace.Project ? note(`${folder}, a git-ignored folder inside the project`) : note(`${folder}, never in the project`);
