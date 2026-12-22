import { openedPage } from '../src/state/open-page';
import { Lead } from '../src/ui/kit/Header';
import { Body, Screen } from '../src/ui/kit/Screen';
import { PageFrame } from '../src/ui/PageFrame';

export default function FullPage() {
  const { url, title } = openedPage();

  return (
    <Screen title={title} lead={Lead.Close} body={Body.Fixed}>
      <PageFrame url={url} />
    </Screen>
  );
}
