import { Trans, useTranslation } from 'react-i18next';
import { lower } from './lower';

export function App() {
  const { t } = useTranslation();

  return (
    <main>
      <h1>{t('home.title')}</h1>
      <p><Trans i18nKey="home.lead" /></p>
      <button>{lower(t('home.cta'))}</button>
    </main>
  );
}
