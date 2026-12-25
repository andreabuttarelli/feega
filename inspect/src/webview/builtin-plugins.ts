import blobsManifest from '@feega/plugin-blobs/manifest';
import brandManifest from '@feega/plugin-brand-logos/manifest';
import gradientsManifest from '@feega/plugin-gradients/manifest';
import phosphorManifest from '@feega/plugin-phosphor/manifest';
import heroiconsManifest from '@feega/plugin-heroicons/manifest';
import lucideManifest from '@feega/plugin-lucide/manifest';
import meshManifest from '@feega/plugin-mesh-gradient/manifest';
import objectManifest from '@feega/plugin-object-3d/manifest';
import postShaderManifest from '@feega/plugin-post-shader/manifest';
import gradientManifest from '@feega/plugin-shadergradient/manifest';
import { laterWorker } from './later-worker';
import type { WorkerLike } from './worker-sandbox';

export type BuiltIn = { manifest: unknown; worker: () => WorkerLike };

export const BUILT_IN: BuiltIn[] = [
  { manifest: blobsManifest, worker: laterWorker(() => import('@feega/plugin-blobs/worker?worker&inline')) },
  { manifest: meshManifest, worker: laterWorker(() => import('@feega/plugin-mesh-gradient/worker?worker&inline')) },
  { manifest: objectManifest, worker: laterWorker(() => import('@feega/plugin-object-3d/worker?worker&inline')) },
  { manifest: gradientManifest, worker: laterWorker(() => import('@feega/plugin-shadergradient/worker?worker&inline')) },
  { manifest: lucideManifest, worker: laterWorker(() => import('@feega/plugin-lucide/worker?worker&inline')) },
  { manifest: brandManifest, worker: laterWorker(() => import('@feega/plugin-brand-logos/worker?worker&inline')) },
  { manifest: gradientsManifest, worker: laterWorker(() => import('@feega/plugin-gradients/worker?worker&inline')) },
  { manifest: phosphorManifest, worker: laterWorker(() => import('@feega/plugin-phosphor/worker?worker&inline')) },
  { manifest: postShaderManifest, worker: laterWorker(() => import('@feega/plugin-post-shader/worker?worker&inline')) },
  { manifest: heroiconsManifest, worker: laterWorker(() => import('@feega/plugin-heroicons/worker?worker&inline')) }
];
