import { Billing } from './acp-agents';
import type { ConfigView, ModeView } from './agent-session';

export type Choice = Pick<ModeView, 'id' | 'name'>;

export type Offer = { provider: string; label: string; billing: Billing; allowed: boolean; unavailable?: string; unknown?: string; checked?: string; modelConfig: string | null; effortConfig: string | null; models: Choice[]; efforts: Choice[]; history?: string[] };

export type HelperAsk = { provider?: string; model?: string; effort?: string };

export type Picked = { ok: true; provider: string; chosen: Record<string, string>; explicit: boolean } | { ok: false; error: string };

export const allowedByDefault = (billing: Billing): boolean => billing === Billing.Subscription;

export const helperAllowed = (billing: Billing, setting: boolean | undefined): boolean => setting ?? allowedByDefault(billing);

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export const isOffer = (offer: Pick<Offer, 'provider' | 'label'>, wanted: string): boolean => same(offer.provider, wanted) || same(offer.label, wanted);

const NONE_REPORTED = 'none reported by the provider';

const listed = (choices: Choice[]): string => choices.map((each) => (each.name === each.id ? each.id : `${each.id} (${each.name})`)).join(', ') || NONE_REPORTED;

const find = (choices: Choice[], wanted: string): Choice | undefined => choices.find((each) => same(each.id, wanted) || same(each.name, wanted));

const refused = (error: string): Picked => ({ ok: false, error });

export function pickHelper(ask: HelperAsk, parent: string, offers: Offer[]): Picked {
  if (!ask.provider && !ask.model && !ask.effort) {
    return { ok: true, provider: parent, chosen: {}, explicit: false };
  }

  const wanted = ask.provider ?? parent;
  const offer = offers.find((each) => isOffer(each, wanted));
  if (!offer) {
    return refused(`Unknown provider "${wanted}". Valid providers: ${offers.map((each) => each.provider).join(', ') || 'none installed'}.`);
  }
  if (offer.unavailable) {
    return refused(`${offer.label} is not available: ${offer.unavailable}`);
  }
  if (offer.unknown && (ask.model || ask.effort)) {
    return refused(`${offer.label} models are not known yet: ${offer.unknown}. Ask again, or leave model and effort out to use its default.`);
  }
  if (!offer.allowed && offer.provider !== parent) {
    return refused(`${offer.label} is off for helpers because it is billed by use. The user turns it on in agent settings.`);
  }

  const chosen: Record<string, string> = {};
  if (ask.model) {
    const model = find(offer.models, ask.model);
    if (!model || !offer.modelConfig) {
      return refused(`${offer.label} has no model "${ask.model}". Valid models: ${listed(offer.models)}.`);
    }
    chosen[offer.modelConfig] = model.id;
  }
  if (ask.effort) {
    const effort = find(offer.efforts, ask.effort);
    if (!offer.effortConfig || (!effort && !ask.model)) {
      return refused(`${offer.label} has no reasoning level "${ask.effort}". Valid levels: ${listed(offer.efforts)}.`);
    }
    chosen[offer.effortConfig] = effort?.id ?? ask.effort;
  }

  return { ok: true, provider: offer.provider, chosen, explicit: true };
}

export function unmet(chosen: Record<string, string>, configs: ConfigView[]): string | null {
  for (const [id, value] of Object.entries(chosen)) {
    const config = configs.find((each) => each.id === id);
    if (config?.current === value) {
      continue;
    }

    return `The provider did not accept ${config?.name ?? id} "${value}" and is on "${config?.current ?? 'unknown'}". Valid: ${listed(config?.values ?? [])}.`;
  }

  return null;
}
