import { readFile, readdir } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { plainName } from './plain-name';
import { writeAtomic } from './settings-safe/atomic-write';
import { pictureFault } from './picture-check';
import { flowLayoutFile, parseFlowLayout, serializeFlowLayout, type FlowLayout } from './flow-layout-file';
import { flowFile, notesFile, parseFlow, parseNotes, serializeFlow, serializeNotes, stepWithoutPicture, type Flow, type FlowImage, type LoadedFlow, type Note } from './flow-record';

const FLOWS_DIR = join('.feega', 'flows');
const DATA_URL = /^data:[^;]+;base64,/;
const IMAGE_TYPE = 'image/webp';
const NOTES_NAME = 'notes.json';
const LAYOUT_NAME = 'layout.json';
const SWARM_FILE = join('.feega', 'swarm.json');

function insideFlows(root: string, path: string): string {
  const full = normalize(join(root, FLOWS_DIR, path));
  if (!full.startsWith(join(root, FLOWS_DIR) + sep)) {
    throw new Error(`Flow path leaves ${FLOWS_DIR}: ${path}`);
  }

  return full;
}

async function write(file: string, content: string | Buffer) {
  await writeAtomic(file, content);
}

export async function saveFlow(root: string, flow: Flow, images: FlowImage[]): Promise<void> {
  const bare = stepWithoutPicture(flow);
  if (bare >= 0) {
    throw new Error(`Step ${bare + 1} of ${flow.slug} has no picture path`);
  }
  for (const image of images) {
    await write(insideFlows(root, image.path), Buffer.from(image.data.replace(DATA_URL, ''), 'base64'));
  }
  await write(join(root, flowFile(plainName(flow.slug))), serializeFlow(flow));
}

async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
}

export type CachedPicture = (path: string) => Promise<Buffer | null>;

async function imageOf(root: string, path: string, cached?: CachedPicture): Promise<string | null> {
  const bytes = (await readFile(insideFlows(root, path)).catch(() => null)) ?? (await cached?.(path)) ?? null;

  return pictureFault(bytes) === null ? `data:${IMAGE_TYPE};base64,${bytes!.toString('base64')}` : null;
}

export async function loadFlows(root: string, cached?: CachedPicture): Promise<LoadedFlow[]> {
  const names = await readdir(join(root, FLOWS_DIR)).catch(() => [] as string[]);
  const loaded: LoadedFlow[] = [];

  for (const name of names.filter((n) => n.endsWith('.json') && n !== NOTES_NAME && n !== LAYOUT_NAME).sort()) {
    const flow = parseFlow((await readText(join(root, FLOWS_DIR, name))) ?? '');
    if (!flow) {
      continue;
    }
    const images: Record<string, string> = {};
    for (const step of flow.steps) {
      if (!step.image) {
        continue;
      }
      const data = await imageOf(root, step.image, cached);
      if (data) {
        images[step.image] = data;
      }
    }
    loaded.push({ flow, images });
  }

  return loaded;
}

export const saveNotes = (root: string, notes: Note[]) => write(join(root, notesFile()), serializeNotes(notes));

export async function loadNotes(root: string): Promise<Note[]> {
  return parseNotes((await readText(join(root, notesFile()))) ?? '');
}

export const saveLayout = (root: string, layout: FlowLayout) => write(join(root, flowLayoutFile()), serializeFlowLayout(layout));

export async function loadLayout(root: string): Promise<FlowLayout> {
  return parseFlowLayout((await readText(join(root, flowLayoutFile()))) ?? '');
}

export const loadSwarm = (root: string): Promise<string | null> => readText(join(root, SWARM_FILE));
