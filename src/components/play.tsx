'use client';
import { credit, other, points, question } from '@/game/engine';
import { BETS, GROUPS } from '@/game/modes';
import { mySeat } from '@/game/protocol';
import { isReady } from '@/game/store';
import type { Answer, Judgement, Round, State } from '@/game/types';
import { Choice, Quit, Status, Title, type ScreenProps } from './ui';

const JUDGEMENTS: [string, Judgement][] = [['Nailed it', 1], ['Close', 0.5], ['Nope', 0]];

/** An answer in words. */
export function say(s: State, r: Round, a: Answer | null) {
  const { type, options } = question(r.q);
  if (a == null) return '';
  if (type === 'pick') return options[Number(a)];
  if (type === 'us') return s.names[Number(a)];
  return type === 'scale' ? `${a} out of 10` : a;
}

const current = (s: State) => {
  const r = s.g!.rounds[s.g!.i], x = question(r.q);
  return { r, x, vote: x.type === 'us', answerer: s.names[r.s], guesser: s.names[other(r.s)] };
};

function Bar({ s, game }: ScreenProps) {
  const { i, rounds } = s.g!;
  return (
    <div>
      <div className="row sp muted"><span>Question {i + 1} of {rounds.length}</span><Quit s={s} game={game} /></div>
      <div className="progress" aria-hidden="true"><i style={{ width: `${(100 * (i + (s.v === 'reveal' ? 1 : 0))) / rounds.length}%` }} /></div>
      {s.live && (
        <div className="row sp under">
          <Status s={s} who={GROUPS[s.group].who} />
          <button type="button" onClick={game.sendHeart}>Send a heart</button>
        </div>
      )}
    </div>
  );
}

function Field({ s, game }: ScreenProps) {
  const { x, vote } = current(s);
  if (x.type === 'text') {
    return (
      <div>
        <label htmlFor="txt">{s.v === 'guess' ? 'Your guess' : 'Your answer'}</label>
        <textarea id="txt" rows={2} maxLength={120} placeholder="Keep it short" value={String(s.draft ?? '')} onChange={(e) => game.setDraft(e.target.value)} />
      </div>
    );
  }
  if (x.type === 'scale') {
    const value = Number(s.draft ?? 5);
    return (
      <div>
        <div className="num" aria-hidden="true">{value}</div>
        <input type="range" min={0} max={10} value={value} aria-label={x.text} onChange={(e) => game.setDraft(Number(e.target.value))} />
        <div className="row sp muted"><span>0: {x.options[0]}</span><span>10: {x.options[1]}</span></div>
      </div>
    );
  }
  return (
    <div className="opts">
      {(vote ? s.names : x.options).map((o, i) => <Choice key={i} on={s.draft === i} onClick={() => game.setDraft(i)}>{o}</Choice>)}
    </div>
  );
}

const Skip = ({ game }: Pick<ScreenProps, 'game'>) => (
  <button type="button" className="plain" onClick={game.skip}>Skip this question</button>
);

export function AnswerScreen({ s, game }: ScreenProps) {
  const { x, vote, answerer, guesser } = current(s);
  const intro = vote
    ? `${answerer}, vote in secret. ${s.live ? `${guesser} is voting too.` : `${guesser} votes next.`}`
    : `${answerer}, answer about yourself. ${s.live ? `${guesser} is guessing what you will say.` : s.g!.mode === 'here' ? `No peeking, ${guesser}.` : ''}`;
  return (
    <>
      <Bar s={s} game={game} />
      <p>{intro}</p>
      <Title>{x.text}</Title>
      <Field s={s} game={game} />
      <button type="button" className="go" disabled={!isReady(s)} onClick={game.lock}>Lock it in</button>
      <div>{s.live ? <Skip game={game} /> : <button type="button" className="plain" onClick={game.swap}>Give me a different question</button>}</div>
    </>
  );
}

export function PassScreen({ s, game }: ScreenProps) {
  const { guesser } = current(s);
  return (
    <>
      <Bar s={s} game={game} />
      <Title>Pass the phone to {guesser}</Title>
      <p>The answer is locked and hidden.</p>
      <button type="button" className="go" onClick={game.take}>I’m {guesser}, I’m ready</button>
    </>
  );
}

export function GuessScreen({ s, game }: ScreenProps) {
  const { x, vote, answerer, guesser } = current(s);
  return (
    <>
      <Bar s={s} game={game} />
      <p>{vote ? `${guesser}, your vote. If you both pick the same person, you both score.` : `${guesser}, what ${s.live ? 'will' : 'did'} ${answerer} answer?`}</p>
      <Title>{x.text}</Title>
      <Field s={s} game={game} />
      {!vote && (
        <fieldset>
          <legend>How sure are you?</legend>
          <div className="bets">
            {BETS.map((b, i) => (
              <Choice key={b.name} on={s.bet === i} onClick={() => game.setBet(i)}>
                {b.name}<small>+{b.win}{b.lose ? ` or −${-b.lose}` : ', no risk'}</small>
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
      <button type="button" className="go" disabled={!isReady(s)} onClick={game.lock}>{s.live ? 'Lock it in' : 'Reveal'}</button>
      <div><Skip game={game} /></div>
    </>
  );
}

export function WaitScreen({ s, game }: ScreenProps) {
  return (
    <>
      <Bar s={s} game={game} />
      <Title>Locked in</Title>
      <p>Waiting for {s.names[other(mySeat(s))]} to finish. The reveal opens on both phones together.</p>
    </>
  );
}

function verdict(s: State): [title: string, line: string] {
  const { r, vote, answerer, guesser } = current(s);
  const c = credit(r), pt = points(r);
  if (c == null) return ['So, was it right?', s.g!.mode === 'open' ? `Be honest, ${guesser}.` : `${answerer} decides.`];
  if (vote) return c ? ['You agree!', 'One point each.'] : ['You two disagree', 'No points, but there is a story here.'];
  const n = Math.abs(pt);
  return [
    c === 1 ? 'Nailed it' : c ? 'So close' : 'Not this time',
    pt ? `${guesser} ${pt > 0 ? 'gains' : 'loses'} ${n} point${n > 1 ? 's' : ''}.` : 'No points lost.',
  ];
}

export function RevealScreen({ s, game }: ScreenProps) {
  const { r, x, vote, answerer, guesser } = current(s);
  const { i, rounds } = s.g!;
  const waiting = !!s.live && s.live.r > i;
  const next = (
    <button type="button" className="go" disabled={waiting || (credit(r) == null && !r.skip)} onClick={game.next}>
      {waiting ? `Waiting for ${s.names[other(mySeat(s))]}` : i + 1 >= rounds.length ? 'See how you did' : 'Next question'}
    </button>
  );
  if (r.skip) {
    return <><Bar s={s} game={game} /><Title>Skipped</Title><p>No points lost. On to the next one.</p>{next}</>;
  }
  const [title, line] = verdict(s);
  // The one who answered judges a written guess. From a code, they are not here, so the guesser does.
  const judging = x.type === 'text' && (!s.live || (r.s === mySeat(s) && !waiting));
  return (
    <>
      <Bar s={s} game={game} />
      <div className="stack"><Title>{title}</Title><p role="status">{line}</p></div>
      <p className="muted">{x.text}</p>
      <div className="ans">
        <div>{answerer} {vote ? 'voted' : 'said'}<b>{say(s, r, r.ans)}</b></div>
        <div>{guesser} {vote ? 'voted' : 'guessed'}<b>{say(s, r, r.guess)}</b></div>
      </div>
      {judging && (
        <div className="bets">
          {JUDGEMENTS.map(([t, v]) => <Choice key={t} on={r.judge === v} onClick={() => game.judge(v)}>{t}</Choice>)}
        </div>
      )}
      <div className="talk"><h3>Talk about it</h3><p>{x.talk || 'Tell the story behind that answer.'}</p></div>
      {next}
    </>
  );
}
