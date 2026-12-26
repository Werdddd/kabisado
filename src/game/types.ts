export type QuestionType = 'pick' | 'scale' | 'text' | 'us';
export type GroupId = 'jowa' | 'pamilya';
/** 0 is the acorn (host, or the first name), 1 is the hazelnut. */
export type Seat = 0 | 1;
export type Answer = string | number;
export type Judgement = 0 | 0.5 | 1;

export type Question = readonly [
  theme: string,
  type: QuestionType,
  text: string,
  options: readonly string[] | 0,
  talk: string,
  group?: GroupId,
];

/** A position in QUESTIONS, or a question the players wrote themselves. */
export type QuestionRef = number | Question;

export interface Round {
  q: QuestionRef;
  /** Who answers. The other one guesses. */
  s: Seat;
  ans: Answer | null;
  guess: Answer | null;
  bet: number;
  skip?: boolean;
  judge?: Judgement;
}

export interface Game {
  /** here: one phone. send: writing a code. open: guessing from a code. */
  mode: 'here' | 'send' | 'open' | 'live';
  i: number;
  stake: string;
  rounds: Round[];
}

/** What this player did in one round of a live game. [null] means skipped. */
export type Move = [answer: Answer | null, bet?: number, judge?: Judgement];

export interface Live {
  host: boolean;
  code: string;
  id: string;
  /** Id of the other player, once they are here. */
  with: string | null;
  /** Id of the current game, so late messages from an older one are ignored. */
  g: number;
  /** How many rounds I have finished, and how many they have. */
  r: number;
  or: number;
  moves: Record<number, Move>;
  /** Rounds the other player has locked in. My own answer is only sent for these. */
  locked: Record<number, true>;
  hearts: number;
  theirHearts: number | null;
  /** 0 not ready, 1 ready, 2 ready and 18 or over. */
  ok: number;
  theirOk: number;
  /** The host's themes, as the guest sees them. */
  moods: string[];
}

export type View =
  | 'home' | 'apart' | 'setup' | 'lobby' | 'answer' | 'pass' | 'guess'
  | 'wait' | 'reveal' | 'sent' | 'paste' | 'opened' | 'end';

/** Kept in localStorage between visits. */
export interface Saved {
  v: View;
  names: [string, string];
  group: GroupId;
  moods: string[];
  len: number;
  first: Seat;
  stake: string;
  mine: Question[];
  seen: number[];
  g: Game | null;
  open: boolean;
  kind: 'live' | 'here' | 'send';
  live: Live | null;
  adult: boolean;
  look: string;
  code: string;
  draft: Answer | null;
  bet: number;
}

export interface State extends Saved {
  /** An error to show on the current screen. */
  msg: string;
  /** Spicy was tapped and we are asking about age. */
  ask: boolean;
  quitArmed: boolean;
  online: boolean;
  /** Bumped to move focus: 'h2' for a new screen, or the id of a field to fix. */
  focus: { id: string; n: number };
  /** Hearts floating up right now. */
  floating: { id: number; seat: Seat }[];
}
