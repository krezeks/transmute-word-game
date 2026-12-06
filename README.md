# TRANSMUTE! The Word Alchemy Game

A word ladder game with an alchemist's bench. Climb from the start word to the
target word by changing exactly one letter at a time. Every step must be a real
word from the built-in 2,348 word dictionary.

You start each run with 100 essence. Every letter you change burns essence
(4, 6 or 10 depending on the word's length). A word that fizzles cracks one of
your three vials, and three cracks end the run. The master sells hints, but his
price rises every time you ask. Finish in the solver-proven par number of steps
for a Perfect Measure.

## Modes

- **Campaign.** Ten hand-dealt transmutations of rising length, 3 letters up to
  5, ending with the classic LEAD to GOLD.
- **Practice.** Endless random ladders at the length you pick.

## Play it

Open `game/index.html` in a browser. The game itself is dependency-free HTML,
CSS and JavaScript (`game/src/main.js`, `game/src/words.js`). The `main.ts`
file at the root is the entry wrapper used when the game runs inside the
make.fun harness.

## History

TRANSMUTE! was built as a standalone web game for the make.fun competition
"Build a word game people want to play". It replaced an earlier entry, FUSE!,
partway through the competition, and its polished version (make.fun submission
01a246bb) is the entry scored in the final. The local git history of this
project, FUSE! commit first and the TRANSMUTE! polish commit last, is the
record of that run.

In December 2026 the game was ported to Reddit as a Devvit Web app for
Reddit's Game of the Day Hackathon, adding a daily puzzle (the same ladder for
every player, seeded by the date), streaks, and a spoiler-free result card
designed for sharing in the comments.

- Reddit app: https://developers.reddit.com/apps/transmute-daily
- Play the daily: https://www.reddit.com/r/TransmuteDaily/

## License

MIT. See `LICENSE`.
