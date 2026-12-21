import { app, contentTracing, shell } from 'electron';
import { join } from 'node:path';
import { TRACE_CATEGORIES, diagnosticsLog, layerBordersWanted, logDir, traceFileName } from './trace-log';

export const TRACE_SHORTCUT = 'CmdOrCtrl+Shift+Alt+T';
const MEMORY_DUMP_INTERVAL_MS = 500;
const LAYER_BORDERS_SWITCH = 'show-composited-layer-borders';

export const applyLayerBorders = (env: Record<string, string | undefined>) => {
  if (layerBordersWanted(env)) {
    app.commandLine.appendSwitch(LAYER_BORDERS_SWITCH);
  }
};

export const startDiagnostics = () => {
  const dir = logDir();
  const log = diagnosticsLog(dir);
  app.on('child-process-gone', (_event, details) => log('child-process-gone', details));
  void app.whenReady().then(async () => log('gpu', { status: app.getGPUFeatureStatus(), info: await app.getGPUInfo('basic').catch(() => null) }));
  let recordingSince: Date | null = null;
  return async () => {
    if (!recordingSince) {
      recordingSince = new Date();
      await contentTracing.startRecording({
        included_categories: TRACE_CATEGORIES,
        memory_dump_config: { triggers: [{ mode: 'light', periodic_interval_ms: MEMORY_DUMP_INTERVAL_MS }] }
      } as Electron.TraceConfig);
      log('trace-start', {});
      return;
    }
    const file = join(dir, traceFileName(recordingSince));
    recordingSince = null;
    await contentTracing.stopRecording(file);
    log('trace-saved', { file });
    shell.showItemInFolder(file);
  };
};
