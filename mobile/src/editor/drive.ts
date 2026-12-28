const TABS: ReadonlySet<string> = new Set(['pages', 'boards', 'flows', 'more']);
const SETTLE_MS = 1500;

export function driveScript(tab: string | undefined, development: boolean): string | undefined {
  if (!development || !tab || !TABS.has(tab)) {
    return undefined;
  }

  return `setTimeout(function(){var b=document.querySelector('[data-testid="phone-tab-${tab}"]');if(b){b.click();}},${SETTLE_MS});true;`;
}

export const backDriven = (drive: string | undefined, development: boolean): boolean => development && drive === 'back';
