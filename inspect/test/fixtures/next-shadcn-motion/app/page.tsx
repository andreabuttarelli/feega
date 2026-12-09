import { Button } from '@/components/ui/button';
import { Hero } from '@/components/hero';

export default function Page() {
  return (
    <main className="flex flex-col items-start gap-6 px-8 py-16">
      <Hero />
      <div className="flex gap-3">
        <Button variant="outline" size="lg">Get started</Button>
        <Button>Docs</Button>
      </div>
      <a href="#more" className="rounded-md bg-sky-600 px-4 py-2 text-white transition-colors duration-300 ease-in-out hover:bg-sky-500">Learn more</a>
    </main>
  );
}
