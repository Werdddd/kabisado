# Kabisado

*Kilala mo ba talaga?* A two-player game about how well you really know each other.

One person answers in secret while the other guesses and bets on how sure they are. Every good guess scoots the acorn and the hazelnut closer on the branch.

## Modes

- **Jowa**, for couples: Romantic, Spicy (18+), Deep, Silly, Memories, Our future, Everyday, Which of us
- **Pamilya**, for family: Family ties, Childhood, At home, Silly, Deep, Everyday, Sino sa atin?

## Ways to play

- Live on two devices, with a link or a 5-character code
- On one phone, passing it back and forth
- At different times, with a link that carries your answers

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev        # http://localhost:3000
npm test           # rules, codes, and whole games between two pretend phones
npm run typecheck
npm run build      # writes the finished site to out/
```

It is a Next.js app exported as plain files, so `out/` works on any static host. There is no server and no database. Live play connects the two devices directly with [PeerJS](https://peerjs.com) and its free public service, and progress is kept in the browser.

If the site lives in a subfolder, build with `BASE_PATH=/folder npm run build`.

### GitHub Pages

`.github/workflows/deploy.yml` tests, builds and publishes on every push to `main`. In the repository's settings, under Pages, set the source to **GitHub Actions** once.

## Where things are

- `src/game/`: the rules, with no React in them
  - `questions.ts` and `modes.ts`: the content
  - `engine.ts`: scoring and choosing questions
  - `protocol.ts` and `net.ts`: what the two phones tell each other, and how
  - `codes.ts`: links and codes for playing at different times
  - `store.ts`: the state of the game and everything a player can do
- `src/components/`: the scene and the screens

## Add a mode or questions

- Modes are in `GROUPS` and theme names in `THEMES`, both in `modes.ts`. A mode's id also goes in `GroupId` in `types.ts`. Each theme's colours are the `[data-mood=...]` lines in `globals.css`.
- Questions are in `questions.ts`. Only add at the end of the list, because codes refer to questions by position.
