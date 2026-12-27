# makefun-botarena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/skhalimon/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/skhalimon/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable duel arena for autonomous bots: two deterministic bot strategies bid sealed on 30 delivery orders (played twice, seats swapped), with a live arena, step-through replay with seed + log hash, a round-robin leaderboard, a version comparison on identical tasks, and JSON duel-log export/import that re-verifies determinism.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step and no network requests: `game/index.html` plus the classic scripts in `game/src/` are the whole app (it also opens straight from disk). `node main.ts` writes `game/`, `screenshots/` and `dossier.json` to `/output` (or `$MAKEFUN_OUTPUT_DIR`). `node test.mjs` runs the determinism and rules tests.

## The duel

- Exactly 30 delivery orders per leg; each needs 1–5 capacity units and pays at most 8–28 points (the ceiling).
- Each bot starts each leg with 24 capacity units. Cost is 3 points per capacity unit.
- On every order both bots see the order size, the price ceiling and their own remaining capacity, and submit one hidden integer bid or pass.
- A bid is valid only if it is above cost, not above the ceiling, and the bot has enough capacity left. An order with no valid bid goes to nobody.
- The lowest valid bid wins; on equal bids the fixed seat priority decides — **Seat 1 wins ties** in both legs.
- The winner spends the capacity and earns its own bid minus its cost.
- The same order sequence is played twice with the seats swapped. The higher total score wins the duel; equal totals are a draw.
- Determinism: the same seed and the same two bots always produce exactly the same duel log. The replay screen shows the seed and a short hash of the log in large type.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step forward and back order by order with both bids, the winner, capacity left and running score visible.
2. **Replay** — open any finished duel from its seed and step through every order, with why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders, seeds 11/42/77), with wins, draws, losses, league points (3 per win, 1 per draw) and average score, plus a head-to-head matrix.
4. **Version comparison** — run bot version X and version Y (default Taktik v1 → v2) against the same three opponents on the same seeds; shows the score difference and lists every order where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full duel log. Import re-runs the duel from its seed and bots and verifies the hash matches exactly.

Keyboard: Space plays/pauses the arena, ←/→ step through arena and replay. URL parameters open a specific state, e.g. `?screen=replay&seed=42&a=sprint&b=taktik-v2&step=17` (this is how `shots.json` screenshots were taken).

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an integer bid, or `null` to pass:

```js
// bid(state) -> integer bid | null (pass)
// state = {
//   seed, leg, seat, orderIndex, ordersLeft,
//   order: { size, ceiling, cost },  // cost = 3 * size
//   ownCapacity, ownScore
// }
// Valid only if cost < bid <= ceiling and ownCapacity >= order.size.
// Must be deterministic: no Math.random, no Date.

BotArenaBots.registerBot({
  id: "my-bot", name: "My Bot",
  tagline: "Bids cost + 4 on small orders",
  bid: function (state) {
    if (state.order.size > 3) return null;
    var bid = state.order.cost + 4;
    return bid <= state.order.ceiling ? bid : null;
  }
});
```

## Add a bot

Add an entry to `REFERENCE_BOTS` in `game/src/reference-bots.js` (or call `BotArenaBots.registerBot(...)` from the browser console). It immediately appears in every bot picker, the leaderboard round-robin and the version comparison. The built-in bots are **Sprint** (bids low to win volume), **Marge** (bids for margin near the ceiling), **Taktik v1** (adapts its threshold to remaining capacity vs orders left), **Taktik v2** (tightened threshold, bids higher, spends down late) and **Zufall-fix** (seeded pseudo-random — identical on every replay).

## Files

- `game/index.html`, `game/src/styles.css` — page and styling
- `game/src/duel-engine.js` — seeded orders, sealed-bid rules, duel log + hash
- `game/src/reference-bots.js` — the bot interface and the five built-in bots
- `game/src/duel-log-export-import.js` — JSON log export/import with hash verification
- `game/src/app.js` — the five screens
- `main.ts`, `vendor/makefun-game.ts` — writes `game/`, `screenshots/`, `dossier.json` to `/output`
- `test.mjs` — determinism and rules tests

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
