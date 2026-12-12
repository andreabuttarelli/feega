import type { Noted } from '../webview/swarm-engine';
import { Severity } from '../webview/swarm-scenario';
import { ReviewStatus, type ReviewNote } from './reviews';

export enum FindingKind {
  Test = 'test',
  Review = 'review'
}

export type Look = { name: string; color: string; initial: string };

export type Found = { id: string; kind: FindingKind; persona: string; look: Look; route: string; note: string; severity: Severity; status?: ReviewStatus; source?: string; selector?: string; device?: string };

export type Filter = { persona?: string; route?: string };

const COLORS = ['#ff6a1a', '#3d7bff', '#1fa971', '#b45cff', '#e8b400', '#ef476f'];

const hashOf = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

export const lookOf = (name: string, slug: string): Look => ({ name, color: COLORS[hashOf(slug) % COLORS.length], initial: (name[0] ?? slug[0] ?? '?').toUpperCase() });

const fromTest = (finding: Noted): Found => ({ id: finding.id, kind: FindingKind.Test, persona: finding.persona.id, look: { name: finding.persona.name, color: finding.persona.color, initial: finding.persona.initial }, route: finding.route, note: finding.note, severity: finding.severity });

const fromReview = (note: ReviewNote, names: Record<string, string>): Found => ({ id: note.id, kind: FindingKind.Review, persona: note.persona, look: lookOf(names[note.persona] ?? note.persona, note.persona), route: note.route, note: note.text, severity: note.severity, status: note.status, source: note.source, selector: note.selector, device: note.device });

export const findingsOf = (tested: Noted[], reviewed: ReviewNote[], names: Record<string, string> = {}): Found[] => [...tested.map(fromTest), ...reviewed.filter((note) => note.status !== ReviewStatus.Resolved).map((note) => fromReview(note, names))];

export const filterFindings = (list: Found[], filter: Filter): Found[] => list.filter((one) => (filter.persona === undefined || one.persona === filter.persona) && (filter.route === undefined || one.route === filter.route));

const unique = (values: string[]) => [...new Set(values)].sort();

export const optionsOf = (list: Found[]) => ({ personas: unique(list.map((one) => one.persona)), routes: unique(list.map((one) => one.route)) });
