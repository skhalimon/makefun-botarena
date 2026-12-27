// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel = exactly 30 orders played twice (leg 1 and leg 2, seats swapped).
// Each bot starts each leg with 24 capacity. Cost is 3 points per capacity unit.
// A valid bid is an integer above cost, at or below the ceiling, with enough
// capacity left; anything else (null, "pass", out of range) is a pass.
// Lowest valid bid wins; on a tie the fixed seat priority decides: Seat 1
// (the left seat) wins ties in both legs, so swapping seats swaps priority.
// The winner spends the order size in capacity and earns bid - cost.
(function (global) {
  "use strict";

  var ORDERS_PER_LEG = 30;
  var START_CAPACITY = 24;
  var COST_PER_UNIT = 3;

  // --- deterministic hashing / RNG (no Math.random anywhere in the engine) ---
  function hashString(text) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  function seedToInt(seed) {
    return parseInt(hashString("botarena-seed:" + String(seed)).slice(0, 8), 16) >>> 0;
  }

  function mulberry32(state) {
    return function () {
      state = (state + 0x6d2b79f5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Deterministic pseudo-random in [0,1) for a named purpose, e.g. Zufall-fix.
  function deterministicRandom(parts) {
    return parseInt(hashString(parts.join(":")).slice(0, 8), 16) / 4294967296;
  }

  // The 30 orders for a seed: size 1-5 capacity units, ceiling 8-28 points.
  function ordersForSeed(seed) {
    var rng = mulberry32(seedToInt(seed));
    var orders = [];
    for (var i = 0; i < ORDERS_PER_LEG; i++) {
      orders.push({
        index: i,
        size: 1 + Math.floor(rng() * 5),
        ceiling: 8 + Math.floor(rng() * 21),
      });
    }
    return orders;
  }

  function bidProblem(bid, order, capacity) {
    var cost = COST_PER_UNIT * order.size;
    if (bid === null || bid === undefined || bid === "pass") return "passed";
    if (!Number.isInteger(bid)) return "not an integer bid";
    if (capacity < order.size) return "not enough capacity (" + capacity + " < " + order.size + ")";
    if (bid <= cost) return "bid " + bid + " is not above cost " + cost;
    if (bid > order.ceiling) return "bid " + bid + " is above ceiling " + order.ceiling;
    return null; // valid
  }

  // The visible state handed to a bot function: the order, its own remaining
  // capacity and score, its seat, and where the duel stands. Nothing about
  // the opponent's hidden bid, capacity or score.
  function visibleState(seed, leg, seat, order, capacity, score) {
    return {
      seed: seed,
      leg: leg,
      seat: seat,
      orderIndex: order.index,
      ordersLeft: ORDERS_PER_LEG - order.index,
      order: { size: order.size, ceiling: order.ceiling, cost: COST_PER_UNIT * order.size },
      ownCapacity: capacity,
      ownScore: score,
    };
  }

  // Play one leg: seat1Bot and seat2Bot are bot objects {id, name, bid(state)}.
  function playLeg(seed, leg, orders, seat1Bot, seat2Bot) {
    var bots = [seat1Bot, seat2Bot];
    var capacity = [START_CAPACITY, START_CAPACITY];
    var score = [0, 0];
    var events = [];
    orders.forEach(function (order) {
      var cost = COST_PER_UNIT * order.size;
      var bids = bots.map(function (bot, seat) {
        var raw = bot.bid(visibleState(seed, leg, seat + 1, order, capacity[seat], score[seat]));
        return raw === undefined ? null : raw;
      });
      var problems = bids.map(function (bid, seat) { return bidProblem(bid, order, capacity[seat]); });
      var valid = problems.map(function (p) { return p === null; });
      var winnerSeat = null, why;
      if (valid[0] && valid[1]) {
        if (bids[0] < bids[1]) { winnerSeat = 1; why = "lower bid (" + bids[0] + " < " + bids[1] + ")"; }
        else if (bids[1] < bids[0]) { winnerSeat = 2; why = "lower bid (" + bids[1] + " < " + bids[0] + ")"; }
        else { winnerSeat = 1; why = "equal bids " + bids[0] + " — fixed Seat 1 priority decides"; }
      } else if (valid[0] || valid[1]) {
        winnerSeat = valid[0] ? 1 : 2;
        why = "only valid bid (Seat " + (valid[0] ? 2 : 1) + " " + problems[valid[0] ? 1 : 0] + ")";
      } else {
        why = "no valid bid — order goes to nobody (Seat 1 " + problems[0] + "; Seat 2 " + problems[1] + ")";
      }
      var earned = 0;
      if (winnerSeat !== null) {
        earned = bids[winnerSeat - 1] - cost;
        capacity[winnerSeat - 1] -= order.size;
        score[winnerSeat - 1] += earned;
      }
      events.push({
        leg: leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: cost,
        seat1Bot: seat1Bot.id, seat2Bot: seat2Bot.id,
        bid1: bids[0], bid2: bids[1],
        valid1: valid[0], valid2: valid[1],
        problem1: problems[0], problem2: problems[1],
        winnerSeat: winnerSeat,
        winnerBot: winnerSeat === null ? null : bots[winnerSeat - 1].id,
        earned: earned, why: why,
        capacityAfter: capacity.slice(), scoreAfter: score.slice(),
      });
    });
    return { events: events, score: score, capacityLeft: capacity };
  }

  // Full duel: botA starts in Seat 1 for leg 1; seats swap for leg 2, same orders.
  function runDuel(seed, botA, botB) {
    var orders = ordersForSeed(seed);
    var leg1 = playLeg(seed, 1, orders, botA, botB);
    var leg2 = playLeg(seed, 2, orders, botB, botA);
    var totalA = leg1.score[0] + leg2.score[1];
    var totalB = leg1.score[1] + leg2.score[0];
    var log = {
      app: "BotArena", version: 1, seed: String(seed),
      botA: botA.id, botB: botB.id,
      rules: { ordersPerLeg: ORDERS_PER_LEG, legs: 2, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, tiePriority: "Seat 1" },
      orders: orders,
      events: leg1.events.concat(leg2.events),
      legScores: [
        { leg: 1, seat1: botA.id, seat2: botB.id, scoreSeat1: leg1.score[0], scoreSeat2: leg1.score[1] },
        { leg: 2, seat1: botB.id, seat2: botA.id, scoreSeat1: leg2.score[0], scoreSeat2: leg2.score[1] },
      ],
      totals: { [botA.id]: totalA, [botB.id]: totalB },
      winner: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
    };
    log.hash = duelLogHash(log);
    return log;
  }

  // Short hash of the canonical duel log (everything except the hash itself).
  function duelLogHash(log) {
    var copy = {};
    Object.keys(log).sort().forEach(function (k) { if (k !== "hash") copy[k] = log[k]; });
    return hashString(JSON.stringify(copy)).slice(0, 12);
  }

  global.BotArenaEngine = {
    ORDERS_PER_LEG: ORDERS_PER_LEG, START_CAPACITY: START_CAPACITY, COST_PER_UNIT: COST_PER_UNIT,
    hashString: hashString, deterministicRandom: deterministicRandom,
    ordersForSeed: ordersForSeed, bidProblem: bidProblem,
    runDuel: runDuel, duelLogHash: duelLogHash,
  };
})(typeof window !== "undefined" ? window : globalThis);
