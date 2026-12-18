export enum LeftTab {
  Layers = 'layers',
  Pages = 'pages',
  Components = 'components',
  Comments = 'comments'
}

export enum Tab {
  Properties = 'properties'
}

export const TAB_LABEL: Record<Tab, string> = {
  [Tab.Properties]: 'Style'
};

export const DEFAULT_TAB = Tab.Properties;


export enum CanvasKind {
  Pages = 'pages',
  Components = 'components'
}

export enum ElementTab {
  Style = 'style',
  Seo = 'seo',
  Issues = 'issues',
  Changes = 'changes'
}

export type TabContext = { onPage: boolean };

type ElementTabRow = { tab: ElementTab; label: string; testid: string; shown: (context: TabContext) => boolean };

const ALWAYS = () => true;

const ELEMENT_TAB_ROWS: ElementTabRow[] = [
  { tab: ElementTab.Style, label: 'Style', testid: 'element-style-tab', shown: ALWAYS },
  { tab: ElementTab.Seo, label: 'SEO', testid: 'element-seo-tab', shown: (context) => context.onPage },
  { tab: ElementTab.Issues, label: 'Issues', testid: 'element-issues-tab', shown: ALWAYS },
  { tab: ElementTab.Changes, label: 'Changes', testid: 'element-changes-tab', shown: ALWAYS }
];

export const elementTabsFor = (context: TabContext): ElementTabRow[] => ELEMENT_TAB_ROWS.filter((row) => row.shown(context));
