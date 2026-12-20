import { lower } from '../../lower';
import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const hero = await getTranslations('Hero');
  const footer = await getTranslations('Footer');
  const format = await getFormatter();

  return (
    <main>
      <h1>{hero('title')}</h1>
      <p>{hero('lead')}</p>
      <button>{hero('cta')}</button>
      <section>
        <p data-price>{format.number(1299, { style: 'currency', currency: 'EUR' })}</p>
        <p data-date>{format.dateTime(new Date('2026-12-09'), { dateStyle: 'long' })}</p>
      </section>
      <footer>
        <p>{footer('greeting', { name: 'Anna' })}</p>
        <a href="#pricing">{footer('pricing')}</a>
        <small>{lower(footer('pricing'))}</small>
      </footer>
    </main>
  );
}
