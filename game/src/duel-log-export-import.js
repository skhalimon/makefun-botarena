// Duel log export / import: the full JSON log of a duel (seed, bots, orders,
// every bid, winner, why, capacity and score after each order, totals, hash).
// Importing re-runs the duel from seed+bots and verifies it reproduces the
// imported log hash exactly — that is the determinism check, in the open.
(function (global) {
  "use strict";
  var E = global.BotArenaEngine, B = global.BotArenaBots;

  function exportDuelLogJson(log) {
    return JSON.stringify(log, null, 2);
  }

  function downloadDuelLog(log) {
    var blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "botarena-duel-seed" + log.seed + "-" + log.botA + "-vs-" + log.botB + "-" + log.hash + ".json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }

  // Returns {log, verified} or throws with a readable reason.
  function importDuelLogJson(text) {
    var log;
    try { log = JSON.parse(text); } catch (e) { throw new Error("Not valid JSON: " + e.message); }
    if (!log || log.app !== "BotArena" || !Array.isArray(log.events) || log.events.length !== 60)
      throw new Error("Not a BotArena duel log (expected app=BotArena and 60 events: 30 orders x 2 legs).");
    if (E.duelLogHash(log) !== log.hash)
      throw new Error("Hash mismatch: log content hashes to " + E.duelLogHash(log) + ", file claims " + log.hash + ". The log was edited.");
    var botA = B.botById(log.botA), botB = B.botById(log.botB);
    if (!botA || !botB) throw new Error("Unknown bot in log: " + log.botA + " / " + log.botB + " (register it first).");
    var rerun = E.runDuel(log.seed, botA, botB);
    if (rerun.hash !== log.hash)
      throw new Error("Re-running seed " + log.seed + " with " + log.botA + " vs " + log.botB + " gives hash " + rerun.hash + ", not " + log.hash + ".");
    return { log: log, verified: true };
  }

  global.BotArenaLog = { exportDuelLogJson: exportDuelLogJson, downloadDuelLog: downloadDuelLog, importDuelLogJson: importDuelLogJson };
})(typeof window !== "undefined" ? window : globalThis);
