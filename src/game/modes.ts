import type { GroupId } from './types';

export const THEMES: Record<string, string> = {
  romantic: 'Romantic', spicy: 'Spicy', deep: 'Deep', silly: 'Silly', memories: 'Memories',
  future: 'Our future', cosy: 'Everyday', us: 'Which of us', pamilya: 'Family ties',
  bata: 'Childhood', bahay: 'At home', sino: 'Sino sa atin?',
};

export interface Mode {
  name: string;
  sub: string;
  /** What the other player is called before we know their name. */
  who: string;
  /** Theme whose colours the start screen uses. */
  look: string;
  themes: string[];
  start: string[];
  stakes: string[];
  example: string;
}

/** A mode is who is playing. To add one: list its themes here, then add its questions. */
export const GROUPS: Record<GroupId, Mode> = {
  jowa: {
    name: 'Jowa', sub: 'For couples', who: 'partner', look: '',
    themes: ['romantic', 'spicy', 'deep', 'silly', 'memories', 'future', 'cosy', 'us'],
    start: ['romantic', 'silly', 'deep', 'us'],
    stakes: ['Picks the next film', 'Gets breakfast in bed', 'No dishes for a week', 'Plans the next date'],
    example: 'What did you think on our first date?',
  },
  pamilya: {
    name: 'Pamilya', sub: 'For family', who: 'family member', look: 'bahay',
    themes: ['pamilya', 'bata', 'bahay', 'silly', 'deep', 'cosy', 'sino'],
    start: ['pamilya', 'bata', 'bahay', 'sino'],
    stakes: ['Picks the ulam', 'No dishes tonight', 'Holds the remote', 'Gets the last piece'],
    example: 'What did you hide from Mum and Dad?',
  },
};

export const isGroup = (x: unknown): x is GroupId => typeof x === 'string' && Object.hasOwn(GROUPS, x);
export const isTheme = (x: unknown): x is string => typeof x === 'string' && Object.hasOwn(THEMES, x);

export const LENGTHS = [8, 12, 20];
/** Rounds in a game played with a long code. */
export const APART_LENGTH = 8;

export const BETS = [
  { name: 'A hunch', win: 1, lose: 0 },
  { name: 'Pretty sure', win: 2, lose: -1 },
  { name: 'Certain', win: 3, lose: -2 },
];
