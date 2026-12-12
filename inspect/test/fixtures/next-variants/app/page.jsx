import { Lead } from './Lead';

export default function Page() {
  return (
    <main>
      <h1 id="title" style={{ fontSize: 56, margin: 0 }}>Plan your launch in an afternoon</h1>
      <Lead />
      <button id="cta" type="button" style={{ padding: '12px 20px', fontSize: 18 }}>Get started</button>
    </main>
  );
}
