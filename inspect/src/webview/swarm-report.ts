import { METERS } from '../swarm/mood';
import { aggregateOf, hasObjection, type Verdict } from '../swarm/verdict';
import type { PersonaRow, Summary } from './swarm-engine';
import { Severity } from './swarm-scenario';

const pathOf = (row: PersonaRow): string => (row.timeline ?? []).map((point) => point.url.split('?')[0]).filter((url, i, all) => i === 0 || url !== all[i - 1]).join(' → ');

const moodLine = (row: PersonaRow): string => {
  const last = row.timeline?.at(-1)?.mood;

  return last ? METERS.map((meter) => `${meter} ${last[meter]}`).join(', ') : '';
};

function verdictLines(verdict: Verdict): string[] {
  return [
    `- Would buy: ${verdict.wouldBuy}. Would sign up: ${verdict.wouldSignUp ? 'yes' : 'no'}. Need fit ${verdict.needFit}/5. Trust ${verdict.trust}/5. NPS ${verdict.nps}/10.`,
    ...(verdict.price ? [`- Price: ${verdict.price.reaction}, ${verdict.price.reason}`] : []),
    ...(hasObjection(verdict.topObjection) ? [`- Top objection: ${verdict.topObjection}`] : []),
    `- What would change my mind: ${verdict.changeMyMind}`,
    `> ${verdict.quote}`
  ];
}

function personaLines(row: PersonaRow): string[] {
  const status = row.abandoned ? 'abandoned' : row.success ? 'got what they came for' : 'stuck';

  return [
    `## ${row.persona.name}: ${row.persona.goal}`,
    `- Result: ${status}. ${row.summary}`,
    ...(pathOf(row) ? [`- Path: ${pathOf(row)}`] : []),
    ...(moodLine(row) ? [`- Mood at the end: ${moodLine(row)}`] : []),
    ...(row.worst ? [`- Mood dropped most at ${row.worst.url.split('?')[0]}, step ${row.worst.step}`] : []),
    ...(row.verdict ? verdictLines(row.verdict) : []),
    ''
  ];
}

export function reportMarkdown(summary: Summary): string {
  const verdicts = summary.personas.flatMap((row) => (row.verdict ? [row.verdict] : []));
  const all = aggregateOf(verdicts);
  const passed = summary.personas.filter((row) => row.success).length;
  const top = [
    '# UX test report',
    '',
    `${passed} of ${summary.personas.length} got what they came for.`,
    ...(all.count > 0 ? [`Buy intent: ${all.buy.yes} yes, ${all.buy.maybe} maybe, ${all.buy.no} no. Average need fit ${all.needFit}/5. Average NPS ${all.nps}/10.${all.objection ? ` Most common objection: ${all.objection}` : ''}`] : []),
    ''
  ];
  const findings = summary.findings.map((one) => `- ${one.persona.name} on ${one.route}${one.severity === Severity.Blocker ? ' (blocker)' : ''}: ${one.note}`);

  return [...top, ...summary.personas.flatMap(personaLines), '## Findings', ...(findings.length > 0 ? findings : ['- None']), ''].join('\n');
}
