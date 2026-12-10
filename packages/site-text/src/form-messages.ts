import { placesOf, type Place, type Source } from './match';
import { segmentsOf, type Segment } from './segments';

export enum FormMessageKind {
  Validation = 'validation',
  Placeholder = 'placeholder',
  Label = 'label',
  Submit = 'submit',
  Success = 'success'
}

export type FormMessage = { id: string; kind: FormMessageKind; label: string; text: string; file: string; occurrence: number; line: number; places: number };

type Rule = { kind: FormMessageKind; before: RegExp; inFile?: RegExp };

const VALIDATION_LIBRARY = /\b(?:zod|yup|valibot|joi|react-hook-form|vee-validate|@vinejs|sveltekit-superforms|arktype|@vuelidate)\b/;
const FORM_FILE = /<form\b|<Form\b|useForm|data-netlify|<input\b|<textarea\b|<select\b/;
const VALIDATOR = '(?:min|max|length|email|url|uuid|cuid|regex|matches|required|nonempty|nonEmpty|refine|superRefine|positive|negative|int|oneOf|notOneOf|test|minLength|maxLength|minValue|maxValue|gte|lte|gt|lt|check|custom|startsWith|endsWith|includes|ip|date|datetime|trim)';
const ARGUMENTS_BEFORE = String.raw`(?:[^'"\`()]*(?:\([^()]*\)[^'"\`()]*)*,\s*)?`;
const OPEN_QUOTE = String.raw`['"\`]`;
const LOOK_BACK = 220;

export const FORM_MESSAGE_LABEL: Record<FormMessageKind, string> = {
  [FormMessageKind.Validation]: 'Validation message',
  [FormMessageKind.Placeholder]: 'Placeholder',
  [FormMessageKind.Label]: 'Field label',
  [FormMessageKind.Submit]: 'Submit button',
  [FormMessageKind.Success]: 'Success message'
};

export const FORM_MESSAGE_SECTION = 'Form messages';

const RULES: Rule[] = [
  { kind: FormMessageKind.Validation, inFile: VALIDATION_LIBRARY, before: new RegExp(String.raw`\b(?:message|required|required_error|invalid_type_error|errorMessage|error)\s*:\s*${OPEN_QUOTE}$`) },
  { kind: FormMessageKind.Validation, inFile: VALIDATION_LIBRARY, before: new RegExp(String.raw`\b${VALIDATOR}\(\s*${ARGUMENTS_BEFORE}${OPEN_QUOTE}$`) },
  { kind: FormMessageKind.Success, before: new RegExp(String.raw`\b(?:success\w*|sent\w*|thanks?\w*|thank_?you\w*|toast\.success\()\s*[:(=]?\s*\{?\s*${OPEN_QUOTE}$`, 'i') },
  { kind: FormMessageKind.Success, before: /\b(?:succeeded|submitted|isSuccess|isSubmitted|success|sent)\s*(?:&&|\?)\s*\(?\s*<\w+[^>]*>\s*$/ },
  { kind: FormMessageKind.Placeholder, before: /\bplaceholder\s*[=:]\s*\{?\s*['"`]?$/ },
  { kind: FormMessageKind.Label, before: new RegExp(String.raw`\blabel\s*[=:]\s*\{?\s*${OPEN_QUOTE}$`) },
  { kind: FormMessageKind.Label, inFile: FORM_FILE, before: /<(?:label|legend)\b[^>]*>\s*$/ },
  { kind: FormMessageKind.Submit, inFile: FORM_FILE, before: /<button\b(?:(?!type=)[^>])*(?:type=["']submit["'])?(?:(?!type=)[^>])*>\s*$/ },
  { kind: FormMessageKind.Submit, before: /\bsubmitLabel\s*[=:]\s*\{?\s*['"`]$/ }
];

const lineOf = (text: string, offset: number) => text.slice(0, offset).split('\n').length;

function kindOf(file: string, segment: Segment): FormMessageKind | null {
  const before = file.slice(Math.max(0, segment.start - LOOK_BACK), segment.start);
  const rule = RULES.find((one) => (!one.inFile || one.inFile.test(file)) && one.before.test(before));

  return rule?.kind ?? null;
}

export function formMessagesOf(sources: Source[]): FormMessage[] {
  const shared = placesOf(sources);
  const out: FormMessage[] = [];
  for (const { path, text } of sources) {
    const seen = new Map<string, number>();
    for (const segment of segmentsOf(path, text)) {
      const occurrence = seen.get(segment.text) ?? 0;
      seen.set(segment.text, occurrence + 1);
      const kind = kindOf(text, segment);
      kind && out.push({ id: `${path}:${segment.start}`, kind, label: FORM_MESSAGE_LABEL[kind], text: segment.text, file: path, occurrence, line: lineOf(text, segment.start), places: (shared.get(segment.text) as Place[]).length });
    }
  }

  return out;
}
