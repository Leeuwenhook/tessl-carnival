# Lasso the Horse (套马)

Catch galloping horses with a lasso pole, the Mongolian horse-catching game.

## How to play

- Horses gallop across the field in three lanes, each at its own speed and distance.
- Move the mouse to aim the lasso pole. The dashed loop shows where your throw will land.
- Hold the mouse button to charge the throw, and let go to throw. The charge
  meter on the right fills and then empties again while you hold; a fuller
  charge opens a wider loop.
- The loop takes half a second to land, so aim ahead of the horse. A loop that
  lands on a horse catches it.
- You have 10 throws. The round ends when the last throw has landed.
- Click again on the game over screen to play another round.

## Scoring

Faster and farther horses score more. Each lane has a fixed score:

| Lane   | Speed    | Points | In the sweet spot |
| ------ | -------- | ------ | ----------------- |
| Far    | 190 px/s | 35     | 53                |
| Middle | 130 px/s | 25     | 38                |
| Near   | 80 px/s  | 15     | 23                |

Let go while the charge is in the sweet spot, the top fifth of the meter, and
a catch scores 1.5 times its points, rounded up. A miss scores 0.

Your final score is saved to the carnival's score board when the round ends.

## Files

- `game.ts`: the game logic (`createState`, `startCharge`, `throwLasso`, `step`,
  `scoreForCatch`) and the `horseLasso` entry, the default export the midway finds.
- `game.test.ts`: tests for the game logic.
