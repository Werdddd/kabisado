# Kabisado

*Kilala mo ba talaga?* A two-player game about how well you really know each other.

One person answers in secret while the other guesses and bets on how sure they are. Every good guess scoots the acorn and the hazelnut closer on the branch.

## Modes

- **Jowa**, for couples: Romantic, Spicy (18+), Deep, Silly, Memories, Our future, Everyday, Which of us
- **Pamilya**, for family: Family ties, Childhood, At home, Silly, Deep, Everyday, Sino sa atin?

## Ways to play

- Live on two devices with a 5-character code
- On one phone, passing it back and forth
- At different times, with a longer code you paste

## Run it

Everything is in `index.html`, with no build step. Put it on any static host, such as GitHub Pages. Live play on a web host connects the two devices with [PeerJS](https://peerjs.com) and its free public service.

## Add a mode or questions

- Modes are listed in `GROUPS` and theme names in `MOODS`. Each theme's colours are the `[data-mood=...]` lines in the CSS.
- Questions are in `Q`. Only add at the end of the list, because codes refer to questions by position.
