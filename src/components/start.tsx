'use client';
import { useRef } from 'react';
import { isJoinCode } from '@/game/codes';
import { question } from '@/game/engine';
import { GROUPS, LENGTHS, THEMES } from '@/game/modes';
import { canStart, capital } from '@/game/protocol';
import type { GroupId, Seat, State } from '@/game/types';
import { Choice, Home, pageLink, Problem, Quit, Status, Title, useCopy, type ScreenProps } from './ui';

const SPICY_NOTE = 'Those questions are flirty and for adults only, and you can skip any of them.';

function NameField({ s, game, seat, label, placeholder }: ScreenProps & { seat: Seat; label: string; placeholder?: string }) {
  return (
    <div>
      <label htmlFor={`n${seat}`}>{label}</label>
      <input type="text" id={`n${seat}`} maxLength={16} autoComplete="off" placeholder={placeholder}
        value={s.names[seat]} onChange={(e) => game.setName(seat, e.target.value)} />
    </div>
  );
}

export function HomeScreen({ s, game }: ScreenProps) {
  const { who } = GROUPS[s.group];
  const invited = isJoinCode(s.code);
  return (
    <>
      <fieldset>
        <legend>Who are you playing with?</legend>
        <div className="two modes">
          {(Object.keys(GROUPS) as GroupId[]).map((k) => (
            <Choice key={k} on={s.group === k} onClick={() => game.setGroup(k)}>{GROUPS[k].name}<small>{GROUPS[k].sub}</small></Choice>
          ))}
        </div>
      </fieldset>
      <p>One of you answers in secret while the other guesses and bets on how sure they are. Every good guess scoots you closer.</p>
      <Problem s={s} />
      <NameField s={s} game={game} seat={0} label="Your name" placeholder={`What does your ${who} call you?`} />
      {invited && <button type="button" className="go" onClick={game.join}>Join game {s.code}</button>}
      <button type="button" className={invited ? undefined : 'go'} onClick={() => game.setup('live')}>Start a {invited ? 'new ' : ''}game</button>
      <form onSubmit={(e) => { e.preventDefault(); game.join(); }}>
        <label htmlFor="jc">Got a code? Join the game</label>
        <div className="join">
          <input type="text" id="jc" maxLength={5} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="5 letters"
            value={s.code} onChange={(e) => game.setCode(e.target.value)} />
          <button>Join</button>
        </div>
      </form>
      <div className="stack">
        <h3>Other ways to play</h3>
        <div className="row">
          <button type="button" onClick={() => game.setup('here')}>On one phone</button>
          <button type="button" onClick={() => game.show('apart')}>At different times</button>
        </div>
      </div>
    </>
  );
}

export function ApartScreen({ s, game }: ScreenProps) {
  return (
    <>
      <Title>Play at different times</Title>
      <p>Answer 8 questions about yourself, then send the link it makes. Your {GROUPS[s.group].who} opens it and guesses whenever they like. You don’t have to be online together.</p>
      <button type="button" className="go" onClick={() => game.setup('send')}>Answer and make a link</button>
      <button type="button" onClick={() => game.show('paste')}>I got a long code</button>
      <div><Home game={game} /></div>
    </>
  );
}

export function PasteScreen({ s, game }: ScreenProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <Title>Paste what you got</Title>
      <div>
        <label htmlFor="in">Code or link</label>
        <textarea id="in" ref={field} className="code" />
      </div>
      <Problem s={s} />
      <button type="button" className="go" onClick={() => game.openCode(field.current?.value ?? '')}>Open it</button>
      <div><Home game={game} /></div>
    </>
  );
}

export function OpenedScreen({ s, game }: ScreenProps) {
  const { rounds } = s.g!;
  const from = s.names[rounds[0].s];
  const spicy = rounds.some((r) => question(r.q).theme === 'spicy');
  return (
    <>
      <Title>{from} wants to know how well you know them</Title>
      <p>They answered {rounds.length} questions about themselves. Guess each one, and bet on how sure you are.</p>
      {spicy && <p className="note">Some of these are Spicy. {SPICY_NOTE}</p>}
      <button type="button" className="go" onClick={game.take}>{spicy ? 'I’m 18 or over, start guessing' : 'Start guessing'}</button>
      <div><Home game={game} /></div>
    </>
  );
}

function OwnQuestions({ s, game }: ScreenProps) {
  const text = useRef<HTMLInputElement>(null);
  const choices = useRef<HTMLInputElement>(null);
  const own = s.mine.map((q, i) => ({ q, i })).filter(({ q }) => (q[5] ?? 'jowa') === s.group);
  const add = () => {
    if (game.addQuestion(text.current!.value, choices.current!.value)) text.current!.value = choices.current!.value = '';
    text.current!.focus();
  };
  return (
    <details open={s.open} onToggle={(e) => game.setOwnOpen(e.currentTarget.open)}>
      <summary>Add your own {GROUPS[s.group].name} questions ({own.length})</summary>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <p className="muted">Inside jokes work best. Write it as “you”, since either of you may have to answer it.</p>
        <div>
          <label htmlFor="cq">Question</label>
          <input type="text" id="cq" ref={text} maxLength={120} placeholder={GROUPS[s.group].example} />
        </div>
        <div>
          <label htmlFor="co">Choices, separated by commas (optional)</label>
          <input type="text" id="co" ref={choices} maxLength={200} placeholder="Leave empty for a written answer" />
        </div>
        <button>Add question</button>
        <ul>
          {own.map(({ q, i }) => (
            <li key={i} className="row sp">
              <span className="grow">{q[2]}</span>
              <button type="button" className="plain" aria-label={`Remove ${q[2]}`} onClick={() => game.removeQuestion(i)}>Remove</button>
            </li>
          ))}
        </ul>
      </form>
    </details>
  );
}

export function SetupScreen({ s, game }: ScreenProps) {
  const { who, themes, stakes } = GROUPS[s.group];
  const live = s.kind === 'live', send = s.kind === 'send';
  const seat = (i: Seat) => s.names[i] || (i ? capital(who) : 'You');
  return (
    <>
      <Title>Set the mood</Title>
      {!live && (
        <div className="two">
          <NameField s={s} game={game} seat={0} label="Your name" />
          <NameField s={s} game={game} seat={1} label={`Your ${who}`} />
        </div>
      )}
      <Problem s={s} />
      <fieldset>
        <legend>Themes, choose as many as you like</legend>
        <div className="row">
          {themes.map((k) => <Choice key={k} on={s.moods.includes(k)} onClick={() => game.toggleMood(k)}>{THEMES[k]}</Choice>)}
        </div>
      </fieldset>
      {s.ask && (
        <div className="note stack" role="alert">
          <p>Spicy questions are flirty and for adults only. You can skip any of them. Are you both 18 or over?</p>
          <div className="row">
            <button type="button" onClick={() => game.confirmAdult(true)}>Yes, turn on Spicy</button>
            <button type="button" className="plain" onClick={() => game.confirmAdult(false)}>No</button>
          </div>
        </div>
      )}
      <div className="row wide">
        {!send && (
          <fieldset>
            <legend>Questions</legend>
            <div className="row">{LENGTHS.map((n) => <Choice key={n} on={s.len === n} onClick={() => game.setLength(n)}>{n}</Choice>)}</div>
          </fieldset>
        )}
        {!live && !send && (
          <fieldset>
            <legend>Answers first</legend>
            <div className="row">{([0, 1] as const).map((i) => <Choice key={i} on={s.first === i} onClick={() => game.setFirst(i)}>{seat(i)}</Choice>)}</div>
          </fieldset>
        )}
      </div>
      {!send && (
        <div>
          <label htmlFor="stake">The winner…</label>
          <input type="text" id="stake" maxLength={60} value={s.stake} onChange={(e) => game.setStake(e.target.value)} />
          <div className="row under">{stakes.map((t) => <Choice key={t} on={s.stake === t} onClick={() => game.setStake(t)}>{t}</Choice>)}</div>
        </div>
      )}
      <OwnQuestions s={s} game={game} />
      <button type="button" className="go" onClick={game.start}>
        {live ? (s.live ? 'Back to the lobby' : 'Get my code') : send ? 'Start answering' : 'Start playing'}
      </button>
      {!s.live && <div><Home game={game} /></div>}
    </>
  );
}

const themeNames = (moods: string[]) => moods.map((k) => THEMES[k]).join(', ');

export function LobbyScreen(p: ScreenProps) {
  return p.s.live!.host ? <HostLobby {...p} /> : <GuestLobby {...p} />;
}

function GuestLobby({ s, game }: ScreenProps) {
  const L = s.live!, host = s.names[0], spicy = L.moods.includes('spicy');
  return (
    <>
      <Title>{L.with ? `You’re in ${host}’s game` : 'Looking for the game'}</Title>
      <Status s={s} who={GROUPS[s.group].who} />
      {L.with && (
        <>
          <p>Themes: {themeNames(L.moods)}.</p>
          {spicy && <p className="note">Spicy is on. {SPICY_NOTE}</p>}
          {L.ok >= (spicy ? 2 : 1) ? <p>Ready. {host} starts the game.</p>
            : <button type="button" className="go" onClick={game.ready}>{spicy ? 'I’m 18 or over, let’s play' : 'I’m ready'}</button>}
        </>
      )}
      <div><Quit s={s} game={game} word="Leave" /></div>
    </>
  );
}

function HostLobby({ s, game }: ScreenProps) {
  const L = s.live!, { who } = GROUPS[s.group], guest = s.names[1];
  const { note, share } = useCopy();
  return (
    <>
      <Title>{L.with ? `${guest} joined` : `Send this code to your ${who}`}</Title>
      {!L.with && (
        <>
          <div className="big">{L.code}</div>
          <p>They open the link, or type the code on this same page and tap Join.</p>
          <button type="button" onClick={() => share('Kilala mo ba talaga ako? Play Kabisado with me:', pageLink(L.code))}>Send invite link</button>
          {note}
        </>
      )}
      <Status s={s} who={who} />
      <p>Themes: {themeNames(s.moods)}. {s.len} questions.</p>
      <button type="button" className="go" disabled={!canStart(s)} onClick={game.begin}>{startLabel(s, who)}</button>
      <div className="row">
        <button type="button" onClick={() => game.setup('live')}>Change themes</button>
        <Quit s={s} game={game} word="Leave" />
      </div>
    </>
  );
}

const startLabel = (s: State, who: string) =>
  canStart(s) ? 'Start the game' : s.live!.with ? `Waiting for ${s.names[1]} to say ready` : `Waiting for your ${who}`;
