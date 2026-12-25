import { app, contentTracing, powerMonitor, shell } from 'electron';
import { join } from 'node:path';
import { stallWatch } from '../../../inspect/src/host/stall-watch';
import { TRACE_CATEGORIES, diagnosticsLog, layerBordersWanted, logDir, traceFileName } from './trace-log';

export const TRACE_SHORTCUT = 'CmdOrCtrl+Shift+Alt+T';
const MEMORY_DUMP_INTERVAL_MS = 500;
const SURFACE_WAIT_SWITCH = 'deadline-to-synchronize-surfaces';
const LAYER_BORDERS_SWITCH = 'show-composited-layer-borders';

export const applyLayerBorders = (env: Record<string, string | undefined>) => {
  if (layerBordersWanted(env)) {
    app.commandLine.appendSwitch(LAYER_BORDERS_SWITCH);
  }
};

export const drawWithoutWaiting = () => app.commandLine.appendSwitch(SURFACE_WAIT_SWITCH, '0');

export const startDiagnostics = () => {
  const dir = logDir();
  const log = diagnosticsLog(dir);
  app.on('child-process-gone', (_event, details) => log('child-process-gone', details));
  app.on('render-process-gone', (_event, contents, { reason, exitCode }) => log('renderer-gone', { surface: contents.getType(), reason, exitCode }));
  let shownGpu = '';
  app.on('gpu-info-update', () => {
    const status = app.getGPUFeatureStatus();
    const now = JSON.stringify(status);
    if (now === shownGpu) {
      return;
    }
    shownGpu = now;
    log('gpu', { status });
  });
  void app.whenReady().then(() => {
    powerMonitor.on('suspend', () => log('sleep', {}));
    powerMonitor.on('resume', () => log('wake', {}));
    stallWatch((ms) => log('app-stalled', { ms }));
  });
  let recordingSince: Date | null = null;
  const toggleTrace = async () => {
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

  return { log, toggleTrace };
};
