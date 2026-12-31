type Words = (match: RegExpMatchArray) => string;

type Row = { test: RegExp; words: Words };

const said = (words: string): Words => () => words;

const SENT_PROMPTS: Row[] = [
  { test: /^Set up one-click \w+ deploys/, words: said('get this site ready to publish') },
  { test: /^The Feega Publish panel ran/, words: said('fix the publish that failed') },
  { test: /^Fix these problems:/, words: said('fix these problems') },
  { test: /^Apply this review comment/, words: said('apply this review comment') },
  { test: /^Map the main UI, MCP/, words: said('map the flows for AI agents') },
  { test: /^Map the main user flows/, words: said('map the flows of this app') },
  { test: /^Make me a new view/, words: said('make a new view') },
  { test: /^On \S+ the .+ is .+\. Make it .+, the same as the other pages/, words: said('make this the same as the other pages') }
];

const GITHUB = /GitHub/;

const SOURCE_WORDS = (source: string): string => (GITHUB.test(source) ? 'on GitHub' : `in ${source}`);

const NOTES: { test: RegExp; words: Words | null }[] = [
  { test: /^Switched to /, words: null },
  { test: /\bAbout \S+ tokens\./, words: null },
  { test: /^This run read (.+)\. Feega now asks before/, words: (match) => `Your agent read text written by others ${SOURCE_WORDS(match[1])}, so it will ask before sending anything` }
];

export const sentWords = (text: string): string | null => {
  for (const row of SENT_PROMPTS) {
    const match = text.match(row.test);
    if (match) {
      return row.words(match);
    }
  }

  return null;
};

export type NoteView = { shown: false } | { shown: true; text: string };

export const noteView = (text: string): NoteView => {
  for (const row of NOTES) {
    const match = text.match(row.test);
    if (match) {
      return row.words ? { shown: true, text: row.words(match) } : { shown: false };
    }
  }

  return { shown: true, text };
};

const OFFER = /\bAbout \S+ tokens\./;

export const isOffer = (text: string): boolean => OFFER.test(text);
