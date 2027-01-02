import type { Component } from 'svelte';
import LazyScreen from './LazyScreen.svelte';
import { Frame, Screen, type Load, type ScreenProps } from './screen.svelte';

function lazyScreen<P extends ScreenProps>(frame: Frame, load: Load<P>): Component<P> {
  const screen = new Screen(load);

  return (internals, props) => LazyScreen(internals, { screen, frame, props });
}

export const FlowsTab = lazyScreen(Frame.Panel, () => import('./FlowsTab.svelte'));
export const ChangesTab = lazyScreen(Frame.Panel, () => import('./ChangesTab.svelte'));
export const DesignsTab = lazyScreen(Frame.Panel, () => import('./DesignsTab.svelte'));
export const DesignPanel = lazyScreen(Frame.Panel, () => import('./DesignPanel.svelte'));
export const BoardCanvas = lazyScreen(Frame.Panel, () => import('./BoardCanvas.svelte'));
export const ViewTabHost = lazyScreen(Frame.Panel, () => import('./ViewTabHost.svelte'));
export const DataPanel = lazyScreen(Frame.Panel, () => import('./DataPanel.svelte'));
export const CollectionsView = lazyScreen(Frame.Panel, () => import('@feega/cms-ui/collections/CollectionsView.svelte'));
export const SeoPanel = lazyScreen(Frame.Panel, () => import('../../../packages/cms-ui/src/SeoPanel.svelte'));
export const PageForm = lazyScreen(Frame.Panel, () => import('./PageForm.svelte'));
export const ContentSide = lazyScreen(Frame.Panel, () => import('./ContentSide.svelte'));
export const FigmaImport = lazyScreen(Frame.Dialog, () => import('./FigmaImport.svelte'));
export const PencilImport = lazyScreen(Frame.Dialog, () => import('./PencilImport.svelte'));
export const PenpotImport = lazyScreen(Frame.Dialog, () => import('./PenpotImport.svelte'));
export const AgentSettings = lazyScreen(Frame.Panel, () => import('./AgentSettings.svelte'));
export const ProductStage = lazyScreen(Frame.Panel, () => import('./home/product/ProductStage.svelte'));
export const LibraryDialog = lazyScreen(Frame.Dialog, () => import('./LibraryDialog.svelte'));
export const PluginBrowser = lazyScreen(Frame.Dialog, () => import('./PluginBrowser.svelte'));
export const ConnectorsDialog = lazyScreen(Frame.Dialog, () => import('./ConnectorsDialog.svelte'));
export const SettingsDialog = lazyScreen(Frame.Dialog, () => import('./SettingsDialog.svelte'));
export const TranslationsPanel = lazyScreen(Frame.Dialog, () => import('./TranslationsPanel.svelte'));
export const BeforeAfterView = lazyScreen(Frame.Dialog, () => import('./before-after/BeforeAfterView.svelte'));
export const CompareView = lazyScreen(Frame.Dialog, () => import('./CompareView.svelte'));
export const InboxDialog = lazyScreen(Frame.Dialog, () => import('./InboxDialog.svelte'));
export const RoutinesPanel = lazyScreen(Frame.Panel, () => import('./RoutinesPanel.svelte'));
export const SwarmTests = lazyScreen(Frame.Panel, () => import('./SwarmTests.svelte'));
export const OnboardingDialog = lazyScreen(Frame.Dialog, () => import('./Onboarding.svelte'));

export const preloadScreens = () => {};
