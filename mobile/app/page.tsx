import { useState } from 'react';
import { openedPage } from '../src/state/open-page';
import { Lead } from '../src/ui/kit/Header';
import { Body, Screen } from '../src/ui/kit/Screen';
import { PageFailed } from '../src/ui/PageFailed';
import { PageFrame } from '../src/ui/PageFrame';

export default function FullPage() {
  const { url, title } = openedPage();
  const [failed, setFailed] = useState(false);

  return (
    <Screen title={title} lead={Lead.Close} body={Body.Fixed}>
      <PageFrame url={url} onFail={() => setFailed(true)} />
      {failed && <PageFailed />}
    </Screen>
  );
}
