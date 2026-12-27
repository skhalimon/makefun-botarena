// BotArena reference bots. THE BOT INTERFACE: a bot is a JavaScript function
//   bid(state) -> integer bid | null (pass)
// state = { seed, leg, seat, orderIndex, ordersLeft,
//           order: { size, ceiling, cost }, ownCapacity, ownScore }
// A bid counts only if cost < bid <= ceiling and ownCapacity >= order.size.
// Bots must be deterministic: same state, same bid (no Math.random, no Date).
(function (global) {
  "use strict";
  var E = global.BotArenaEngine;

  function clampBid(bid, state) {
    if (state.ownCapacity < state.order.size) return null;
    if (bid <= state.order.cost || bid > state.order.ceiling) return null;
    return Math.round(bid);
  }

  // Sprint: bids barely above cost to win volume; burns capacity fast.
  function sprintBid(state) {
    var o = state.order, margin = o.ceiling - o.cost;
    if (margin < 3 || o.size > 4) return null;
    return clampBid(o.cost + Math.max(2, Math.ceil(margin * 0.18)), state);
  }

  // Marge: only takes orders with real margin, bids near the ceiling.
  function margeBid(state) {
    var o = state.order, margin = o.ceiling - o.cost;
    if (margin < 5) return null;
    return clampBid(o.cost + Math.ceil(margin * 0.68), state);
  }

  // Taktik v1: adapts to remaining capacity vs orders left. When capacity is
  // plentiful relative to the orders left it bids low; when scarce it holds
  // out for high margin per capacity unit.
  function taktikV1Bid(state) {
    var o = state.order, margin = o.ceiling - o.cost;
    var density = margin / o.size;                       // margin per capacity unit
    var scarcity = state.ownCapacity / Math.max(1, state.ordersLeft); // capacity per order left
    var threshold = scarcity > 1.2 ? 1.2 : scarcity > 0.7 ? 2.2 : 3.4;
    if (density < threshold) return null;
    var shade = scarcity > 1.2 ? 0.30 : scarcity > 0.7 ? 0.45 : 0.60;
    return clampBid(o.cost + Math.max(2, Math.round(margin * shade)), state);
  }

  // Taktik v2: v1's capacity-aware threshold, tightened, but it bids higher
  // (v1 won too many cheap orders and starved itself), and in the last five
  // orders it spends down: unused capacity is worth nothing, so it drops its
  // threshold and shades bids down to actually win.
  function taktikV2Bid(state) {
    var o = state.order, margin = o.ceiling - o.cost;
    var density = margin / o.size;
    var scarcity = state.ownCapacity / Math.max(1, state.ordersLeft);
    var late = state.ordersLeft <= 5;
    var threshold = scarcity > 1.2 ? 1.8 : scarcity > 0.7 ? 2.8 : 4.0;
    if (late) threshold = Math.min(threshold, 0.8);
    if (density < threshold) return null;
    var shade = late ? 0.25 : scarcity > 1.2 ? 0.45 : scarcity > 0.7 ? 0.55 : 0.65;
    return clampBid(o.cost + Math.max(2, Math.round(margin * shade)), state);
  }

  // Zufall-fix: seeded pseudo-random. The "random" value is a hash of
  // seed+leg+seat+order, so every replay bids identically.
  function zufallFixBid(state) {
    var o = state.order, margin = o.ceiling - o.cost;
    if (margin < 1) return null;
    var r = E.deterministicRandom(["zufall-fix", state.seed, state.leg, state.seat, state.orderIndex]);
    if (r < 0.25) return null; // passes a quarter of orders
    return clampBid(o.cost + 1 + Math.floor(r * margin), state);
  }

  var REFERENCE_BOTS = [
    { id: "sprint", name: "Sprint", tagline: "Bids low, wins volume, burns capacity", bid: sprintBid },
    { id: "marge", name: "Marge", tagline: "Holds out for margin, bids near the ceiling", bid: margeBid },
    { id: "taktik-v1", name: "Taktik v1", tagline: "Adapts threshold to capacity vs orders left", bid: taktikV1Bid },
    { id: "taktik-v2", name: "Taktik v2", tagline: "v1 tightened: bids higher, spends down late", bid: taktikV2Bid },
    { id: "zufall-fix", name: "Zufall-fix", tagline: "Seeded pseudo-random, identical on every replay", bid: zufallFixBid },
  ];

  function botById(id) {
    for (var i = 0; i < REFERENCE_BOTS.length; i++) if (REFERENCE_BOTS[i].id === id) return REFERENCE_BOTS[i];
    return null;
  }

  // Register your own bot: BotArenaBots.registerBot({id, name, tagline, bid}).
  function registerBot(bot) {
    if (!bot || !bot.id || typeof bot.bid !== "function") throw new Error("A bot needs {id, name, bid(state)}");
    if (botById(bot.id)) throw new Error("Duplicate bot id: " + bot.id);
    REFERENCE_BOTS.push(bot);
    return bot;
  }

  global.BotArenaBots = { REFERENCE_BOTS: REFERENCE_BOTS, botById: botById, registerBot: registerBot };
})(typeof window !== "undefined" ? window : globalThis);
