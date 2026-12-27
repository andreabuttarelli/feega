import { describe, expect, it } from 'vitest';
import { buildFlowMap } from './build';
import { memoryFiles } from './files';
import { MapFramework } from './types';

const PROJECT = memoryFiles({
  'package.json': '{"dependencies":{"next":"15.0.0"}}',
  'src/app/layout.tsx': 'import Link from "next/link";\nexport default function Layout({ children }) { return <body><nav><Link href="/pricing">Pricing</Link></nav>{children}</body>; }',
  'src/app/page.tsx': 'import Link from "next/link";\nimport { Hero } from "@/components/Hero";\nexport default function Home() { return <main><Hero /><Link href="/login">Sign in</Link></main>; }',
  'src/components/Hero.tsx': 'import Link from "next/link";\nexport function Hero() { return <Link href="/pricing">See the plans</Link>; }',
  'src/app/pricing/page.tsx': 'export default function Pricing() { return <a href="/login">Start</a>; }',
  'src/app/login/page.tsx': 'export default function Login() { return <form action="/api/login"><button>Go</button></form>; }',
  'src/app/dashboard/page.tsx': 'import { redirect } from "next/navigation";\nexport default function Dashboard() { redirect("/login"); }',
  'src/app/dashboard/loading.tsx': 'export default function Loading() { return <p>Loading the dashboard</p>; }',
  'src/app/api/login/route.ts': 'import { redirect } from "next/navigation";\nexport async function POST() { redirect("/dashboard"); }'
});

describe('buildFlowMap on a Next.js app router project', () => {
  const map = buildFlowMap({ project: 'next-fixture', files: PROJECT });

  it('reads the project as Next.js', () => {
    expect(map.framework).toBe(MapFramework.NextJs);
    expect(map.note).toBeNull();
  });

  it('finds every page of the app folder', () => {
    expect(map.screens.map((screen) => screen.route).sort()).toEqual(['/', '/dashboard', '/login', '/pricing']);
  });

  it('draws the links of pages, layouts and components', () => {
    const pairs = map.edges.map((edge) => `${edge.from}>${edge.to}`);

    expect(pairs).toContain('/>/login');
    expect(pairs).toContain('/>/pricing');
    expect(pairs).toContain('/pricing>/login');
  });

  it('follows a form through a route handler that redirects', () => {
    expect(map.edges.some((edge) => edge.from === '/login' && edge.to === '/dashboard')).toBe(true);
  });
});
