import { isAbsolute, relative } from 'node:path';
import { ToView, type ViewMessage } from '../messages';
import type { BuyerPersona } from '../personas/persona';
import { personasStore } from './personas-store';
import { routeOfFile } from './page-route';
import { reviewsStore, type ReviewPatch } from './reviews-store';

type Deps = { root: () => string; post: (message: ViewMessage) => unknown };

export function personasHost({ root, post }: Deps) {
  const personas = () => personasStore(root());
  const reviews = () => reviewsStore(root());

  const showPersonas = async () => post({ kind: ToView.Personas, personas: await personas().list() });
  const showReviews = async () => post({ kind: ToView.Reviews, notes: await reviews().list() });

  return {
    show: () => Promise.all([showPersonas(), showReviews()]),
    async save(persona: BuyerPersona) {
      await personas().save(persona);
      await showPersonas();
    },
    async remove(slug: string) {
      await personas().remove(slug);
      await showPersonas();
    },
    async updateNote(id: string, patch: ReviewPatch) {
      await reviews().update(id, patch);
      await showReviews();
    },
    async removeNote(id: string) {
      await reviews().remove(id);
      await showReviews();
    },
    async edited(file: string) {
      const inside = isAbsolute(file) ? relative(root(), file) : file;
      const route = routeOfFile(inside);
      if (await reviews().edited(inside, route ? [route] : [])) {
        await showReviews();
      }
    },
    watch() {
      const people = personas().watch(() => void showPersonas());
      const notes = reviews().watch(() => void showReviews());

      return { dispose: () => (people.dispose(), notes.dispose()) };
    }
  };
}
