import { Showcase } from './Showcase';

export function App() {
  return (
    <main>
      <Showcase title="Team plan" description="Everything a small team needs." count={5} progress={60} tone="lg" tags={['design', 'code']} items={[{ label: 'Seat', qty: 2 }]} accent="#e8542a" />
    </main>
  );
}
