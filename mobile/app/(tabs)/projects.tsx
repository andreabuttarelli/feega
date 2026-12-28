import { useState } from 'react';
import { Column, ShellLayout } from '../../src/layout';
import { HomeView } from '../../src/state/home';
import { ViewTabKind } from '../../src/state/view-tabs';
import { AccountPill } from '../../src/ui/AccountPill';
import { Centered, useLayout } from '../../src/ui/Centered';
import { DesktopShell } from '../../src/ui/DesktopShell';
import { Lead } from '../../src/ui/kit/Header';
import { Body, Screen } from '../../src/ui/kit/Screen';
import { OwnComputerSheet } from '../../src/ui/OwnComputerSheet';
import { DevicePill, ProjectsPanel } from '../../src/ui/ProjectsPanel';

export default function Projects() {
  const { mode } = useLayout();
  const [pairing, setPairing] = useState(false);
  const [shown, setShown] = useState<HomeView>(HomeView.Grid);

  if (mode === ShellLayout.Desktop) {
    return <DesktopShell initialTab={ViewTabKind.Projects} />;
  }

  const actions = shown === HomeView.Locked ? [<AccountPill key="account" />] : [<DevicePill key="device" onPress={() => setPairing(true)} />, <AccountPill key="account" />];

  return (
    <Screen title="projects" lead={Lead.Back} actions={actions} body={Body.Fixed} column={Column.List}>
      <Centered width={Column.List}>
        <ProjectsPanel onPair={() => setPairing(true)} onShown={setShown} />
      </Centered>
      {pairing ? <OwnComputerSheet onClose={() => setPairing(false)} /> : null}
    </Screen>
  );
}
