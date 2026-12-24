import { Moment, Wait, allReady, settled, type State } from '../../../../../packages/home-ui/src/new-project/machine';
import { ImportProblem, Source, SLOTS } from '../../../../../packages/home-ui/src/new-project/model';

const LEAD_IN = /^(?:(?:voglio|vorrei|vorremmo|facciamo|fammi|creami|crea|costruisci|costruiamo)(?:\s+(?:fare|creare|costruire|farmi))*|(?:i\s+want\s+to|i'd\s+like\s+to|let's|please)?\s*(?:build|make|create)(?:\s+me)?|new\s+product:?|new\s+app:?|nuovo\s+prodotto:?)\s*/i;
const MAX_IDEA = 48;

export const ideaOf = (request: string): string => {
  const trimmed = request.trim();
  const cleaned = trimmed.replace(LEAD_IN, '').replace(/^[:\s]+/, '').replace(/[.!?]+$/, '');
  const idea = cleaned.length > 0 ? cleaned : trimmed;

  return idea.length > MAX_IDEA ? `${idea.slice(0, MAX_IDEA).trimEnd()}...` : idea;
};

const SOURCE_NAME: Record<Source, string> = { [Source.NewLook]: '', [Source.Figma]: 'Figma', [Source.Penpot]: 'Penpot' };

const askLine = (state: State) => (state.source === Source.NewLook ? 'what are we making?' : `send me the ${SOURCE_NAME[state.source]} link.`);

const looksLine = (state: State) => {
  if (state.source !== Source.NewLook) {
    return state.imported ? `here is the design system from ${SOURCE_NAME[state.source]}. use it if it looks right.` : `reading your ${SOURCE_NAME[state.source]} file.`;
  }
  const idea = ideaOf(state.request);
  if (allReady(state)) {
    return `three looks for ${idea}. pick the one you like.`;
  }

  return settled(state) && SLOTS.some((slot) => state.columns[slot]?.wait === Wait.Ready) ? `some looks for ${idea} did not come out. use one of the others.` : `drawing three looks for ${idea}.`;
};

const buildLine = (state: State) => {
  if (state.failure) {
    return 'it did not build. you can try again or go back to the looks.';
  }

  return state.done ? 'it is ready. opening it.' : `building ${ideaOf(state.request)}.`;
};

export const sayOf = (state: State): string => (state.moment === Moment.Ask ? askLine(state) : state.moment === Moment.Looks ? looksLine(state) : buildLine(state));

export type ProblemSay = { text: string; button: string | null };

const CONNECT = 'connect Figma';

const PROBLEM_SAY: Record<ImportProblem, ProblemSay> = {
  [ImportProblem.SignedOut]: { text: 'Figma is read through your Feega account, and you are not signed in.', button: CONNECT },
  [ImportProblem.NotConnected]: { text: 'Figma is not connected to your team yet.', button: CONNECT },
  [ImportProblem.Unreadable]: { text: 'I could not read that file. check the link and send it again.', button: null },
  [ImportProblem.Unsupported]: { text: 'I cannot read Penpot files from here yet. tell me the idea instead, or bring the file in once the project is open.', button: null }
};

export const problemSay = (problem: ImportProblem): ProblemSay => PROBLEM_SAY[problem];
