import type { Noted } from '../webview/swarm-engine';
import { Severity } from '../webview/swarm-scenario';
import { avatarSeedOf, type BuyerPersona } from './persona';
import { ReviewStatus, type ReviewNote } from './reviews';

export enum FindingKind {
  Test = 'test',
  Review = 'review'
}

export type Look = { name: string; seed: string };

export type Folk = Record<string, { name: string; seed: string }>;

export type Found = { id: string; kind: FindingKind; persona: string; look: Look; route: string; note: string; severity: Severity; status?: ReviewStatus; source?: string; selector?: string; device?: string };

export type Filter = { persona?: string; route?: string };

export const folkOf = (personas: Pick<BuyerPersona, 'slug' | 'name' | 'seed'>[]): Folk => Object.fromEntries(personas.map((one) => [one.slug, { name: one.name, seed: avatarSeedOf(one) }]));

export const lookOf = (slug: string, folk: Folk): Look => ({ name: folk[slug]?.name ?? slug, seed: folk[slug]?.seed ?? slug });

const fromTest = (finding: Noted): Found => ({ id: finding.id, kind: FindingKind.Test, persona: finding.persona.id, look: { name: finding.persona.name, seed: finding.persona.seed ?? finding.persona.id }, route: finding.route, note: finding.note, severity: finding.severity });

const fromReview = (note: ReviewNote, folk: Folk): Found => ({ id: note.id, kind: FindingKind.Review, persona: note.persona, look: lookOf(note.persona, folk), route: note.route, note: note.text, severity: note.severity, status: note.status, source: note.source, selector: note.selector, device: note.device });

export const findingsOf = (tested: Noted[], reviewed: ReviewNote[], folk: Folk = {}): Found[] => [...tested.map(fromTest), ...reviewed.filter((note) => note.status !== ReviewStatus.Resolved).map((note) => fromReview(note, folk))];

export const filterFindings = (list: Found[], filter: Filter): Found[] => list.filter((one) => (filter.persona === undefined || one.persona === filter.persona) && (filter.route === undefined || one.route === filter.route));

const unique = (values: string[]) => [...new Set(values)].sort();

export const optionsOf = (list: Found[]) => ({ personas: unique(list.map((one) => one.persona)), routes: unique(list.map((one) => one.route)) });
