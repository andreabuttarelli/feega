import { ToView, type ViewMessage } from '../messages';

const PROJECT_READS = new Set<ToView>([
  ToView.Design,
  ToView.Ignored,
  ToView.Drift,
  ToView.Typography,
  ToView.TextDrift,
  ToView.Buttons,
  ToView.DesignFindings,
  ToView.Library,
  ToView.Routes,
  ToView.Components,
  ToView.ComponentPreviews,
  ToView.ComponentExamples,
  ToView.ProjectImages,
  ToView.Flows,
  ToView.FlowsCache,
  ToView.Collections,
  ToView.DataList,
  ToView.Personas,
  ToView.Reviews
]);

export const waitsForTheHand = (message: Pick<ViewMessage, 'kind'> & { flow?: string }): boolean => PROJECT_READS.has(message.kind) || (message.kind === ToView.AgentAsk && message.flow !== undefined);
