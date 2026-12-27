// BotArena app: Arena (live duel), Replay, Leaderboard, Version comparison,
// Developer page. All screens are driven by the deterministic duel engine;
// URL params (?screen=replay&seed=42&a=sprint&b=taktik-v2&step=17) open a
// specific state, which is also how the screenshots were taken.
(function () {
  "use strict";
  var E = window.BotArenaEngine, B = window.BotArenaBots, L = window.BotArenaLog;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function botName(id) { var b = B.botById(id); return b ? b.name : id; }
  function fillBotSelect(sel, value) {
    sel.innerHTML = B.REFERENCE_BOTS.map(function (b) {
      return '<option value="' + esc(b.id) + '"' + (b.id === value ? " selected" : "") + ">" + esc(b.name) + "</option>";
    }).join("");
  }

  // ---- tabs ----
  function showScreen(name) {
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.add("hidden"); });
    $("screen-" + name).classList.remove("hidden");
    document.querySelectorAll("#tabs button").forEach(function (b) { b.classList.toggle("active", b.dataset.screen === name); });
    // Re-render so the log scrolls to the current order now the screen is visible.
    if (name === "arena" && arena.log) arenaRender();
    if (name === "replay" && replay.log) replayRender();
  }
  document.querySelectorAll("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { showScreen(b.dataset.screen); });
  });

  // ---- shared stage rendering (arena + replay) ----
  function totalsAt(log, cursor) {
    var totals = {}; totals[log.botA] = 0; totals[log.botB] = 0;
    for (var i = 0; i < cursor; i++) {
      var ev = log.events[i];
      if (ev.winnerBot) totals[ev.winnerBot] += ev.earned;
    }
    return totals;
  }
  function bidHtml(bid, valid, revealed) {
    if (!revealed) return '<div class="bid pass">? <small>sealed bid</small></div>';
    if (bid === null || bid === "pass" || bid === undefined) return '<div class="bid pass">PASS</div>';
    return '<div class="bid' + (valid ? "" : " pass") + '">' + esc(bid) + " <small>points" + (valid ? "" : " (invalid)") + "</small></div>";
  }
  function botCard(log, seatBotId, seat, bid, valid, revealed, capacity, legScore, total, isWinner) {
    var bot = B.botById(seatBotId);
    return '<div class="botcard' + (isWinner ? " winner" : "") + '">' +
      '<span class="seat">Seat ' + seat + (seat === 1 ? " · wins ties" : "") + "</span>" +
      '<div class="name">' + esc(botName(seatBotId)) + (isWinner ? " 🏆" : "") + "</div>" +
      '<div class="tag">' + esc(bot ? bot.tagline : "") + "</div>" +
      bidHtml(bid, valid, revealed) +
      '<div class="scoreRow"><span>Leg score <b>' + legScore + '</b></span><span>Duel total <b>' + total + "</b></span></div>" +
      '<div class="capbar"><div class="capfill" style="width:' + Math.round(capacity / 24 * 100) + '%"></div></div>' +
      '<div class="caplabel">Capacity left: ' + capacity + " / 24 units</div></div>";
  }
  function renderStage(el, log, cursor) {
    var revealed = cursor > 0;
    var ev = revealed ? log.events[cursor - 1] : log.events[0];
    var totals = totalsAt(log, cursor);
    var cap = revealed ? ev.capacityAfter : [24, 24];
    var legScore = revealed ? ev.scoreAfter : [0, 0];
    var finished = cursor >= 60;
    var html = '<div class="stage">' +
      botCard(log, ev.seat1Bot, 1, ev.bid1, ev.valid1, revealed, cap[0], legScore[0], totals[ev.seat1Bot], revealed && ev.winnerSeat === 1) +
      '<div class="ordercard"><div class="onum">LEG ' + ev.leg + " · ORDER " + (ev.index + 1) + " / 30</div>" +
      '<div class="big">📦 × ' + ev.size + "</div>" +
      '<div class="facts">needs <b>' + ev.size + " capacity</b><br>ceiling <b>" + ev.ceiling + " pts</b><br>cost <b>" + ev.cost + " pts</b> (3/unit)</div></div>" +
      botCard(log, ev.seat2Bot, 2, ev.bid2, ev.valid2, revealed, cap[1], legScore[1], totals[ev.seat2Bot], revealed && ev.winnerSeat === 2);
    if (revealed) {
      html += '<div class="why">' + (ev.winnerBot
        ? "<b>" + esc(botName(ev.winnerBot)) + " wins</b> order " + (ev.index + 1) + " and earns <b>+" + ev.earned + "</b> — " + esc(ev.why) + "."
        : "<b>Nobody wins</b> order " + (ev.index + 1) + " — " + esc(ev.why) + ".") + "</div>";
    } else {
      html += '<div class="why">Bids are sealed. Press <b>Play</b> or <b>Step</b> to reveal order 1.</div>';
    }
    if (finished) {
      html += '<div class="final">' + (log.winner
        ? "🏆 " + esc(botName(log.winner)) + " wins the duel " + totals[log.botA] + " – " + totals[log.botB]
        : "🤝 Draw " + totals[log.botA] + " – " + totals[log.botB]) +
        ' <span class="hint">(' + esc(botName(log.botA)) + " vs " + esc(botName(log.botB)) + ", seed " + esc(log.seed) + ", hash " + esc(log.hash) + ")</span></div>";
    }
    el.innerHTML = html + "</div>";
  }
  function renderLog(el, log, cursor) {
    var rows = ["<table><tr><th>Leg</th><th>#</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>" +
      esc(botName(log.events[0].seat1Bot)) + " / Seat 1 bid</th><th>Seat 2 bid</th><th>Winner</th><th>Earned</th><th>Why</th><th>Capacity</th><th>Leg score</th></tr>"];
    log.events.forEach(function (ev, i) {
      if (ev.index === 0) rows.push('<tr class="leghead"><td colspan="12">Leg ' + ev.leg + " — " + esc(botName(ev.seat1Bot)) + " in Seat 1 (tie priority), " + esc(botName(ev.seat2Bot)) + " in Seat 2 · both start with 24 capacity</td></tr>");
      if (i >= cursor) {
        rows.push("<tr><td>" + ev.leg + "</td><td>" + (ev.index + 1) + "</td><td>" + ev.size + "</td><td>" + ev.ceiling + "</td><td>" + ev.cost + '</td><td colspan="7" class="hint">sealed…</td></tr>');
        return;
      }
      function bidCell(bid, valid, problem) {
        if (bid === null || bid === undefined) return "pass";
        return esc(bid) + (valid ? "" : ' <span class="lose">(' + esc(problem) + ")</span>");
      }
      rows.push('<tr' + (i === cursor - 1 ? ' class="current"' : "") + "><td>" + ev.leg + "</td><td>" + (ev.index + 1) +
        "</td><td>" + ev.size + "</td><td>" + ev.ceiling + "</td><td>" + ev.cost + "</td><td>" + bidCell(ev.bid1, ev.valid1, ev.problem1) +
        "</td><td>" + bidCell(ev.bid2, ev.valid2, ev.problem2) + "</td><td>" +
        (ev.winnerBot ? '<span class="win">' + esc(botName(ev.winnerBot)) + "</span>" : "—") +
        "</td><td>" + (ev.earned ? "+" + ev.earned : "0") + '</td><td class="why-cell">' + esc(ev.why) +
        "</td><td>" + ev.capacityAfter.join("/") + "</td><td>" + ev.scoreAfter.join("–") + "</td></tr>");
    });
    el.innerHTML = rows.join("") + "</table>";
    var cur = el.querySelector("tr.current");
    if (cur) el.scrollTop = Math.max(0, cur.offsetTop - el.clientHeight / 2);
  }

  // ---- Arena ----
  var arena = { log: null, cursor: 0, timer: null };
  function arenaRender() {
    $("arena-seed-show").textContent = arena.log.seed;
    $("arena-hash").textContent = arena.log.hash;
    $("arena-progress").textContent = arena.cursor + " / 60 orders";
    renderStage($("arena-stage"), arena.log, arena.cursor);
    renderLog($("arena-log"), arena.log, arena.cursor);
    $("arena-play").textContent = arena.timer ? "⏸ Pause" : "▶ Play";
  }
  function arenaNew(cursor) {
    var a = $("arena-a").value, b = $("arena-b").value;
    if (a === b) { b = B.REFERENCE_BOTS.find(function (x) { return x.id !== a; }).id; $("arena-b").value = b; }
    arena.log = E.runDuel($("arena-seed").value.trim() || "42", B.botById(a), B.botById(b));
    arena.cursor = Math.max(0, Math.min(60, cursor || 0));
    arenaStop(); arenaRender();
  }
  function arenaStop() { if (arena.timer) { clearInterval(arena.timer); arena.timer = null; } }
  $("arena-new").addEventListener("click", function () { arenaNew(0); });
  $("arena-fwd").addEventListener("click", function () { arenaStop(); arena.cursor = Math.min(60, arena.cursor + 1); arenaRender(); });
  $("arena-back").addEventListener("click", function () { arenaStop(); arena.cursor = Math.max(0, arena.cursor - 1); arenaRender(); });
  $("arena-play").addEventListener("click", function () {
    if (arena.timer) { arenaStop(); arenaRender(); return; }
    if (arena.cursor >= 60) arena.cursor = 0;
    arena.timer = setInterval(function () {
      arena.cursor++;
      if (arena.cursor >= 60) arenaStop();
      arenaRender();
    }, 650);
    arenaRender();
  });

  // ---- Replay ----
  var replay = { log: null, cursor: 0 };
  function replayRender() {
    $("replay-seed-show").textContent = replay.log.seed;
    $("replay-hash").textContent = replay.log.hash;
    $("replay-progress").textContent = replay.cursor + " / 60";
    $("replay-slider").value = replay.cursor;
    renderStage($("replay-stage"), replay.log, replay.cursor);
    renderLog($("replay-log"), replay.log, replay.cursor);
  }
  function replayOpen(log, cursor) {
    replay.log = log || E.runDuel($("replay-seed").value.trim() || "42", B.botById($("replay-a").value), B.botById($("replay-b").value));
    replay.cursor = Math.max(0, Math.min(60, cursor || 0));
    replayRender();
  }
  $("replay-open").addEventListener("click", function () { replayOpen(null, 0); });
  $("replay-fwd").addEventListener("click", function () { replay.cursor = Math.min(60, replay.cursor + 1); replayRender(); });
  $("replay-back").addEventListener("click", function () { replay.cursor = Math.max(0, replay.cursor - 1); replayRender(); });
  $("replay-slider").addEventListener("input", function () { replay.cursor = Number(this.value); replayRender(); });

  // ---- Leaderboard: round-robin, both seat orders ----
  var LEAGUE_SEEDS = [11, 42, 77];
  function runLeague() {
    var stats = {};
    B.REFERENCE_BOTS.forEach(function (b) { stats[b.id] = { id: b.id, w: 0, d: 0, l: 0, pts: 0, score: 0, n: 0 }; });
    var matrix = {};
    for (var i = 0; i < B.REFERENCE_BOTS.length; i++) for (var j = i + 1; j < B.REFERENCE_BOTS.length; j++) {
      LEAGUE_SEEDS.forEach(function (seed) {
        [0, 1].forEach(function (swap) {
          var A = swap ? B.REFERENCE_BOTS[j] : B.REFERENCE_BOTS[i];
          var Bb = swap ? B.REFERENCE_BOTS[i] : B.REFERENCE_BOTS[j];
          var log = E.runDuel(seed, A, Bb), ta = log.totals[A.id], tb = log.totals[Bb.id];
          stats[A.id].score += ta; stats[Bb.id].score += tb; stats[A.id].n++; stats[Bb.id].n++;
          matrix[A.id + ">" + Bb.id] = (matrix[A.id + ">" + Bb.id] || 0) + (ta > tb ? 1 : 0);
          matrix[Bb.id + ">" + A.id] = (matrix[Bb.id + ">" + A.id] || 0) + (tb > ta ? 1 : 0);
          if (ta > tb) { stats[A.id].w++; stats[A.id].pts += 3; stats[Bb.id].l++; }
          else if (tb > ta) { stats[Bb.id].w++; stats[Bb.id].pts += 3; stats[A.id].l++; }
          else { stats[A.id].d++; stats[Bb.id].d++; stats[A.id].pts++; stats[Bb.id].pts++; }
        });
      });
    }
    var rows = Object.values(stats).sort(function (x, y) { return y.pts - x.pts || y.score - x.score; });
    var html = '<div class="card"><table class="league"><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score / duel</th><th>Duels</th></tr>';
    rows.forEach(function (s, i) {
      html += '<tr><td class="rank">' + (i + 1) + "</td><td><b>" + esc(botName(s.id)) + '</b> <span class="hint">' + esc(B.botById(s.id).tagline) + "</span></td><td>" +
        s.w + "</td><td>" + s.d + "</td><td>" + s.l + '</td><td class="pts">' + s.pts + "</td><td>" + (s.score / s.n).toFixed(1) + "</td><td>" + s.n + "</td></tr>";
    });
    html += "</table></div>";
    html += '<div class="card"><div class="logtitle">Head-to-head duel wins (row beat column, of 6 duels)</div><table><tr><th></th>' +
      B.REFERENCE_BOTS.map(function (b) { return "<th>" + esc(b.name) + "</th>"; }).join("") + "</tr>";
    B.REFERENCE_BOTS.forEach(function (r) {
      html += "<tr><td><b>" + esc(r.name) + "</b></td>" + B.REFERENCE_BOTS.map(function (c) {
        return "<td>" + (r.id === c.id ? "·" : (matrix[r.id + ">" + c.id] || 0)) + "</td>";
      }).join("") + "</tr>";
    });
    $("league-out").innerHTML = html + "</table></div>";
  }
  $("league-run").addEventListener("click", runLeague);

  // ---- Version comparison ----
  function outcome(ev, versionId) {
    if (!ev.winnerBot) return "nobody";
    return ev.winnerBot === versionId ? "version +" + ev.earned : "opponent +" + ev.earned;
  }
  function runVersions() {
    var x = B.botById($("ver-x").value), y = B.botById($("ver-y").value);
    var seeds = $("ver-seeds").value.split(/[,\s]+/).filter(Boolean);
    if (!seeds.length) seeds = ["42"];
    var opponents = B.REFERENCE_BOTS.filter(function (b) { return b.id !== x.id && b.id !== y.id; }).slice(0, 3);
    var changed = [], totalsX = 0, totalsY = 0;
    var html = '<div class="card"><table class="league"><tr><th>Opponent (same seeds ' + esc(seeds.join(", ")) + ")</th><th>" +
      esc(x.name) + " total</th><th>" + esc(y.name) + ' total</th><th>Difference (Y − X)</th><th>X W-D-L</th><th>Y W-D-L</th></tr>';
    opponents.forEach(function (opp) {
      var sx = 0, sy = 0, wx = [0, 0, 0], wy = [0, 0, 0];
      seeds.forEach(function (seed) {
        var lx = E.runDuel(seed, x, opp), ly = E.runDuel(seed, y, opp);
        sx += lx.totals[x.id]; sy += ly.totals[y.id];
        wx[lx.totals[x.id] > lx.totals[opp.id] ? 0 : lx.totals[x.id] === lx.totals[opp.id] ? 1 : 2]++;
        wy[ly.totals[y.id] > ly.totals[opp.id] ? 0 : ly.totals[y.id] === ly.totals[opp.id] ? 1 : 2]++;
        lx.events.forEach(function (evx, i) {
          var evy = ly.events[i];
          if (outcome(evx, x.id) !== outcome(evy, y.id)) {
            changed.push({ seed: seed, opp: opp.name, leg: evx.leg, index: evx.index, size: evx.size, ceiling: evx.ceiling,
              from: outcome(evx, x.id), to: outcome(evy, y.id) });
          }
        });
      });
      totalsX += sx; totalsY += sy;
      var diff = sy - sx;
      html += "<tr><td><b>" + esc(opp.name) + "</b></td><td>" + sx + "</td><td>" + sy + '</td><td class="' +
        (diff > 0 ? "win" : diff < 0 ? "lose" : "draw") + '">' + (diff > 0 ? "+" : "") + diff + "</td><td>" +
        wx.join("-") + "</td><td>" + wy.join("-") + "</td></tr>";
    });
    var totalDiff = totalsY - totalsX;
    html += '<tr><td><b>All three opponents</b></td><td><b>' + totalsX + "</b></td><td><b>" + totalsY + '</b></td><td class="' +
      (totalDiff > 0 ? "win" : totalDiff < 0 ? "lose" : "draw") + '"><b>' + (totalDiff > 0 ? "+" : "") + totalDiff + "</b></td><td></td><td></td></tr></table>" +
      '<p class="hint">' + esc(y.name) + (totalDiff > 0 ? " scores " + totalDiff + " more than " : totalDiff < 0 ? " scores " + (-totalDiff) + " less than " : " ties ") +
      esc(x.name) + " on identical orders against identical opponents. " + changed.length + " of " + (opponents.length * seeds.length * 60) + " orders changed outcome.</p></div>";
    html += '<div class="card"><div class="logtitle">Orders where the result changed (' + esc(x.name) + " → " + esc(y.name) + ')</div><div class="logscroll"><table>' +
      "<tr><th>Seed</th><th>Opponent</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceiling</th><th>" + esc(x.name) + "</th><th>" + esc(y.name) + "</th></tr>" +
      changed.map(function (c) {
        return "<tr><td>" + esc(c.seed) + "</td><td>" + esc(c.opp) + "</td><td>" + c.leg + "</td><td>" + (c.index + 1) +
          "</td><td>" + c.size + "</td><td>" + c.ceiling + "</td><td>" + esc(c.from) + '</td><td class="win">' + esc(c.to) + "</td></tr>";
      }).join("") + "</table></div></div>";
    $("ver-out").innerHTML = html;
  }
  $("ver-run").addEventListener("click", runVersions);

  // ---- Developer: export / import ----
  $("dev-export").addEventListener("click", function () {
    $("dev-json").value = L.exportDuelLogJson(arena.log);
    $("dev-msg").textContent = "Exported seed " + arena.log.seed + ", hash " + arena.log.hash + " (" + arena.log.events.length + " events).";
  });
  $("dev-download").addEventListener("click", function () { L.downloadDuelLog(arena.log); });
  $("dev-import").addEventListener("click", function () {
    try {
      var result = L.importDuelLogJson($("dev-json").value);
      $("dev-msg").textContent = "✓ Verified: re-running seed " + result.log.seed + " reproduces hash " + result.log.hash + " exactly. Loaded into Replay.";
      $("replay-a").value = result.log.botA; $("replay-b").value = result.log.botB; $("replay-seed").value = result.log.seed;
      replayOpen(result.log, 60); showScreen("replay");
    } catch (err) { $("dev-msg").textContent = "✗ " + err.message; }
  });
  $("dev-bots").innerHTML = '<div class="logtitle">Built-in bots</div><div class="botlist">' +
    B.REFERENCE_BOTS.map(function (b) { return "<b>" + esc(b.name) + "</b> (<code>" + esc(b.id) + "</code>) — " + esc(b.tagline); }).join("<br>") + "</div>";

  // Keyboard: Space = play/pause in Arena, ←/→ = step in Arena and Replay.
  document.addEventListener("keydown", function (e) {
    if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
    var arenaVisible = !$("screen-arena").classList.contains("hidden");
    var replayVisible = !$("screen-replay").classList.contains("hidden");
    if (e.code === "Space" && arenaVisible) { e.preventDefault(); $("arena-play").click(); }
    if (e.key === "ArrowRight" && arenaVisible) $("arena-fwd").click();
    if (e.key === "ArrowLeft" && arenaVisible) $("arena-back").click();
    if (e.key === "ArrowRight" && replayVisible) $("replay-fwd").click();
    if (e.key === "ArrowLeft" && replayVisible) $("replay-back").click();
  });

  // ---- init from URL params (also used for screenshots) ----
  var q = new URLSearchParams(location.search);
  fillBotSelect($("arena-a"), q.get("a") || "sprint");
  fillBotSelect($("arena-b"), q.get("b") || "taktik-v2");
  fillBotSelect($("replay-a"), q.get("a") || "sprint");
  fillBotSelect($("replay-b"), q.get("b") || "taktik-v2");
  fillBotSelect($("ver-x"), q.get("x") || "taktik-v1");
  fillBotSelect($("ver-y"), q.get("y") || "taktik-v2");
  if (q.get("seed")) { $("arena-seed").value = q.get("seed"); $("replay-seed").value = q.get("seed"); }
  if (q.get("seeds")) $("ver-seeds").value = q.get("seeds");
  var step = Number(q.get("step") || 0);
  arenaNew(step);
  replayOpen(null, step);
  runLeague();
  runVersions();
  showScreen(q.get("screen") || "arena");
})();
