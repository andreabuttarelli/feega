import { Lead } from '../components/Lead';

export default function Home() {
  return (
    <main style={{ fontFamily: 'system-ui', padding: 48 }}>
      <h1 id="title" style={{ fontSize: 56, margin: 0 }}>Plan your launch in an afternoon</h1>
      <Lead />
      <button id="cta" type="button" style={{ padding: '12px 20px', fontSize: 18 }}>Get started</button>
    </main>
  );
}
