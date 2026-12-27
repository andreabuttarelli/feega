type Ports = { pathOf: (file: File) => string; open: (paths: string[]) => void };

const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') === true;

export function hearFolderDrops(page: Pick<Window, 'addEventListener'>, { pathOf, open }: Ports) {
  const folders = new Set<string>();
  const accept = (event: DragEvent) => {
    if (carriesFiles(event)) {
      event.preventDefault();
    }
  };
  const take = (event: DragEvent) => {
    if (!event.isTrusted || !event.dataTransfer) {
      return;
    }
    const found = [...event.dataTransfer.items]
      .filter((item) => item.webkitGetAsEntry()?.isDirectory)
      .map((item) => pathOf(item.getAsFile()!))
      .filter(Boolean);
    found.forEach((path) => folders.add(path));
    if (found.length > 0) {
      open(found);
    }
  };
  page.addEventListener('drop', take, true);
  page.addEventListener('dragover', accept);
  page.addEventListener('drop', accept);

  return (file: File): boolean => folders.has(pathOf(file));
}
