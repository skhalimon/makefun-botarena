// Determinism + rules test: node test.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert";

const ctx = { console };
vm.createContext(ctx);
for (const f of ["game/src/duel-engine.js", "game/src/reference-bots.js", "game/src/duel-log-export-import.js"])
  vm.runInContext(readFileSync(new URL(f, import.meta.url), "utf8"), ctx);
const E = ctx.BotArenaEngine, B = ctx.BotArenaBots, L = ctx.BotArenaLog;

// Orders: exactly 30, size 1-5, ceiling 8-28.
const orders = E.ordersForSeed(42);
assert.equal(orders.length, 30);
for (const o of orders) {
  assert.ok(o.size >= 1 && o.size <= 5, "size range");
  assert.ok(o.ceiling >= 8 && o.ceiling <= 28, "ceiling range");
}

// Determinism: same seed + same bots -> identical log and hash, twice.
const a = B.botById("sprint"), b = B.botById("taktik-v2");
const log1 = E.runDuel(42, a, b), log2 = E.runDuel(42, a, b);
assert.equal(JSON.stringify(log1), JSON.stringify(log2));
assert.equal(log1.hash, log2.hash);
assert.equal(log1.events.length, 60, "30 orders x 2 legs");
// Different seed -> different orders/hash.
assert.notEqual(E.runDuel(43, a, b).hash, log1.hash);

// Rules on every event of every pairing.
for (const botA of B.REFERENCE_BOTS) for (const botB of B.REFERENCE_BOTS) {
  if (botA.id === botB.id) continue;
  const log = E.runDuel(7, botA, botB);
  for (const ev of log.events) {
    assert.equal(ev.cost, 3 * ev.size);
    for (const [bid, valid] of [[ev.bid1, ev.valid1], [ev.bid2, ev.valid2]])
      if (valid) assert.ok(Number.isInteger(bid) && bid > ev.cost && bid <= ev.ceiling);
    if (ev.valid1 && ev.valid2 && ev.bid1 === ev.bid2) assert.equal(ev.winnerSeat, 1, "tie -> Seat 1");
    if (ev.winnerSeat) assert.equal(ev.earned, (ev.winnerSeat === 1 ? ev.bid1 : ev.bid2) - ev.cost);
    assert.ok(ev.capacityAfter.every((c) => c >= 0 && c <= 24));
  }
  // Totals equal the sum of leg scores; winner is the higher total or draw.
  assert.equal(log.totals[botA.id], log.legScores[0].scoreSeat1 + log.legScores[1].scoreSeat2);
  assert.equal(log.totals[botB.id], log.legScores[0].scoreSeat2 + log.legScores[1].scoreSeat1);
}

// Export/import round-trip verifies; tampering is rejected.
const json = L.exportDuelLogJson(log1);
assert.equal(L.importDuelLogJson(json).verified, true);
assert.throws(() => L.importDuelLogJson(json.replace('"earned": ' + log1.events.find(e => e.earned).earned, '"earned": 999')), /Hash mismatch/);

console.log("All BotArena tests passed. seed42 sprint vs taktik-v2:", log1.totals, "hash", log1.hash);
