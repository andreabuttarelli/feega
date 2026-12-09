import { getTranslations, setRequestLocale } from 'next-intl/server';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const hero = await getTranslations('Hero');
  const footer = await getTranslations('Footer');

  return (
    <main>
      <h1>{hero('title')}</h1>
      <p>{hero('lead')}</p>
      <button>{hero('cta')}</button>
      <footer>
        <p>{footer('greeting', { name: 'Anna' })}</p>
        <a href="#pricing">{footer('pricing')}</a>
      </footer>
    </main>
  );
}
