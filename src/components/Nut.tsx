import type { ReactNode } from 'react';
import type { Seat } from '@/game/types';

export type Mood = 'open' | 'shut' | 'joy' | 'think' | 'wink' | 'oops';

const EYES: Record<Mood, ReactNode> = {
  open: <><g fill="#2a1609"><circle cx="43" cy="82" r="6"/><circle cx="77" cy="82" r="6"/></g><g fill="#fff"><circle cx="45" cy="80" r="2"/><circle cx="79" cy="80" r="2"/></g></>,
  shut: <><path d="M35 82q8 7 16 0M69 82q8 7 16 0"/></>,
  joy: <><path d="M35 84q8-11 16 0M69 84q8-11 16 0"/></>,
  think: <><g fill="#2a1609"><circle cx="46" cy="78" r="6"/><circle cx="80" cy="78" r="6"/></g><path d="M36 66q8-6 15-2M71 62q8-3 14 3"/></>,
  wink: <><circle cx="43" cy="82" r="6" fill="#2a1609"/><path d="M69 82q8-7 16 0"/></>,
  oops: <><path d="M37 76l11 6-11 6M83 76l-11 6 11 6"/></>,
};

const MOUTHS: Record<Mood, ReactNode> = {
  open: <><path d="M52 97q8 8 16 0"/></>,
  shut: <><path d="M55 99h10"/></>,
  joy: <><path d="M49 95h22q-2 16-11 16t-11-16Z" fill="#8a2438"/></>,
  think: <><path d="M56 100q5-4 10 0"/></>,
  wink: <><path d="M50 96q12 10 19-2"/></>,
  oops: <><path d="M50 102q5-7 10 0t10 0"/></>,
};

const ACORN = (
  <>
    <path d="M16 56h88c4 44-18 70-44 80C34 126 12 100 16 56Z" fill="#dc9a3e"/>
    <path d="M80 56h24c4 44-18 70-44 80 22-22 26-52 20-80Z" fill="#bb7a28"/>
    <path d="M26 70q0 18 8 32" stroke="#f6cd84" strokeWidth="6"/>
    <path d="M58 14q-2-10 8-16" stroke="#5b3416" strokeWidth="7"/>
    <path d="M8 58C6 28 30 12 60 12s54 16 52 46q-52 14-104 0Z" fill="#84502a"/>
    <path d="M84 17c20 8 30 22 28 41q-14 4-28 5 10-24 0-46Z" fill="#643a1b"/>
    <path d="M26 38l12 8 12-10 12 10 12-10" stroke="#a86d3e" strokeWidth="4"/>
  </>
);

const HAZELNUT = (
  <>
    <path d="M60 26C96 34 110 62 106 92 102 122 82 134 60 134S18 122 14 92C10 62 24 34 60 26Z" fill="#c67a3c"/>
    <path d="M60 26c36 8 50 36 46 66-4 30-24 42-46 42 34-22 38-70 0-108Z" fill="#a65f2b"/>
    <path d="M34 52q-10 12-10 28" stroke="#eab277" strokeWidth="6"/>
    <path d="M60 40C34 46 16 40 8 24c14 2 18-4 22-12 8 8 14 6 20-4 4 8 14 8 20 0 6 10 12 12 20 4 4 8 8 14 22 12-8 16-26 22-52 16Z" fill="#6fb23f"/>
    <path d="M60 40c26 6 44 0 52-16-14 2-18-4-22-12-8 38-30 28-30 28Z" fill="#4a8a30"/>
  </>
);

/** Seat 0 is the acorn, seat 1 the hazelnut. */
export function Nut({ seat, mood }: { seat: Seat; mood: Mood }) {
  return (
    <svg viewBox="0 -6 120 152" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M46 128v14M74 128v14" stroke="#4a2810" strokeWidth="7" />
      {seat ? HAZELNUT : ACORN}
      <g stroke="#2a1609" strokeWidth="4">
        <g stroke={mood === 'open' ? 'none' : undefined}>{EYES[mood]}</g>
        {MOUTHS[mood]}
      </g>
      <g fill="#ff7a9f" opacity=".75"><ellipse cx="31" cy="96" rx="7" ry="5" /><ellipse cx="89" cy="96" rx="7" ry="5" /></g>
    </svg>
  );
}
