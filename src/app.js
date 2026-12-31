// Chai Dhaba Tycoon — canvas renderer, input and sound. Logic lives in game.js.
(function () {
  "use strict";
  var G = window.DhabaGame;
  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var W = canvas.width, H = canvas.height;

  var els = {};
  ["coins", "goal", "timer", "hearts", "combo", "day", "best", "tray", "stove",
   "message", "overlay", "overlayTitle", "overlayText", "nextDay", "restart",
   "sound", "share"].forEach(function (id) { els[id] = document.getElementById(id); });

  var menuBtns = Array.prototype.slice.call(document.querySelectorAll("[data-item]"));
  var seatEls = [0, 1, 2, 3].map(function (i) {
    return {
      card: document.getElementById("seat" + i),
      name: document.getElementById("seat" + i + "Name"),
      order: document.getElementById("seat" + i + "Order"),
      bar: document.getElementById("seat" + i + "Bar"),
      serve: document.getElementById("seat" + i + "Serve")
    };
  });

  var state = G.createGame(20261231, 1);
  var floaters = [];       // "+Rs 240" texts rising off the counter
  var steam = [];          // kettle steam particles
  var soundOn = true;
  var audio = null;
  var best = 0;
  try { best = Number(localStorage.getItem("chai-dhaba-best") || 0); } catch (e) { best = 0; }

  var SEAT_X = [150, 370, 590, 810];

  function beep(freq, dur, delay, type) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var t = audio.currentTime + (delay || 0);
      var osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain); gain.connect(audio.destination);
      osc.start(t); osc.stop(t + dur);
    } catch (e) { /* sound is a garnish, never a blocker */ }
  }
  function ding() { beep(1180, 0.18, 0, "triangle"); }
  function chaChing() { beep(880, 0.12, 0, "triangle"); beep(1320, 0.16, 0.09, "triangle"); beep(1760, 0.22, 0.18, "triangle"); }
  function grumble() { beep(180, 0.3, 0, "sawtooth"); beep(140, 0.35, 0.12, "sawtooth"); }

  function say(text) { els.message.textContent = text; }

  function cook(itemId) {
    var res = G.startCooking(state, itemId);
    if (res.ok) {
      say(res.item.icon + " " + res.item.name + " is on the " + res.item.station + "…");
      beep(520, 0.08, 0, "triangle");
    } else if (res.reason === "stove-full") {
      say("All three burners are busy — serve someone first!");
    } else if (res.reason === "tray-full") {
      say("The tray is full — serve a customer before cooking more.");
    }
    refresh();
  }

  function serve(seat) {
    var res = G.serveCustomer(state, seat);
    if (res.ok) {
      chaChing();
      floaters.push({ x: SEAT_X[seat], y: 300, text: "+Rs " + res.payment, life: 1.6, color: "#1e8449" });
      say(res.name + " paid Rs " + res.bill + (res.tip ? " + Rs " + res.tip + " tip" : "") +
          (res.comboBonus ? " + Rs " + res.comboBonus + " combo bonus" : "") + ". Shukriya!");
    } else if (res.reason === "missing") {
      var names = res.missing.map(function (id) { return G.MENU_BY_ID[id].icon + " " + G.MENU_BY_ID[id].name; });
      say("Still missing: " + names.join(", ") + " — cook it from the menu below.");
      beep(300, 0.15, 0, "square");
    }
    refresh();
  }

  menuBtns.forEach(function (btn) {
    btn.addEventListener("click", function () { cook(btn.getAttribute("data-item")); });
  });
  seatEls.forEach(function (s, i) {
    s.serve.addEventListener("click", function () { serve(i); });
  });
  canvas.addEventListener("click", function (ev) {
    var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, width: W };
    var x = (ev.clientX - rect.left) * (W / (rect.width || W));
    var seat = 0, bestDist = 1e9;
    SEAT_X.forEach(function (sx, i) {
      var d = Math.abs(x - sx);
      if (d < bestDist) { bestDist = d; seat = i; }
    });
    if (state.seats[seat]) serve(seat);
  });
  document.addEventListener("keydown", function (ev) {
    var k = (ev.key || "").toLowerCase();
    var idx = "123456".indexOf(k);
    if (idx !== -1 && G.MENU[idx]) cook(G.MENU[idx].id);
    var seat = "qwer".indexOf(k);
    if (seat !== -1) serve(seat);
  });

  els.restart.addEventListener("click", function () {
    state = G.createGame(20261231 + Math.floor(Math.random() * 100000), 1);
    floaters = [];
    els.overlay.style.display = "none";
    say("A fresh morning at the dhaba. First customer is on the way!");
    refresh();
  });
  els.nextDay.addEventListener("click", function () {
    state = G.nextDay(state);
    els.overlay.style.display = "none";
    say("Day " + state.day + " — goal Rs " + state.goal + ". The rush gets busier!");
    refresh();
  });
  els.sound.addEventListener("click", function () {
    soundOn = !soundOn;
    els.sound.textContent = soundOn ? "🔊 Sound on" : "🔇 Sound off";
  });
  els.share.addEventListener("click", function () {
    var s = G.daySummary(state);
    var text = "☕ Chai Dhaba Tycoon — Day " + s.day + ": earned Rs " + s.totalCoins +
      ", served " + s.served + " customers, best combo x" + s.bestCombo +
      ". Play: https://faryal-anum.github.io/chai-dhaba-tycoon/";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
      say("Score copied — share the challenge!");
    } else {
      say(text);
    }
  });

  function heartsText() {
    var out = "";
    for (var i = 0; i < G.MAX_HEARTS; i++) out += i < state.hearts ? "❤️" : "🖤";
    return out;
  }

  function refresh() {
    els.coins.textContent = "Rs " + state.coins;
    els.goal.textContent = "Goal Rs " + state.goal;
    els.timer.textContent = Math.ceil(state.timeLeft) + "s";
    els.hearts.textContent = heartsText();
    els.combo.textContent = state.combo > 1 ? "Combo x" + state.combo : "Combo —";
    els.day.textContent = "Day " + state.day;
    els.best.textContent = best ? "Best Rs " + best : "";
    els.tray.textContent = state.tray.length
      ? state.tray.map(function (id) { return G.MENU_BY_ID[id].icon; }).join(" ")
      : "empty";
    els.stove.textContent = state.cooking.length
      ? state.cooking.map(function (c) {
          var left = Math.max(0, c.doneAt - state.elapsed);
          return G.MENU_BY_ID[c.itemId].icon + " " + left.toFixed(1) + "s";
        }).join(" · ")
      : "idle";
    menuBtns.forEach(function (btn) {
      btn.disabled = state.status !== "playing" ||
        state.cooking.length >= G.MAX_COOKING ||
        state.tray.length + state.cooking.length >= G.MAX_TRAY;
    });
    seatEls.forEach(function (s, i) {
      var c = state.seats[i];
      if (!c) {
        s.name.textContent = "Seat " + (i + 1) + " — empty";
        s.order.textContent = "Waiting for a customer…";
        s.bar.style.width = "0%";
        s.serve.disabled = true;
        s.card.className = "seat empty";
      } else {
        var frac = Math.max(0, c.patience / c.maxPatience);
        s.name.textContent = c.name;
        s.order.textContent = c.order.map(function (id) {
          return G.MENU_BY_ID[id].icon + " " + G.MENU_BY_ID[id].name;
        }).join(" + ") + "  ·  Rs " + G.orderValue(c.order);
        s.bar.style.width = Math.round(frac * 100) + "%";
        s.bar.style.background = frac > 0.5 ? "#1e8449" : frac > 0.25 ? "#d4ac0d" : "#c0392b";
        s.serve.disabled = !G.canServe(state, i);
        s.card.className = "seat" + (G.canServe(state, i) ? " ready" : "");
      }
    });
  }

  function handleEvents() {
    state.events.splice(0).forEach(function (ev) {
      if (ev.type === "ready") {
        ding();
        say(G.MENU_BY_ID[ev.itemId].icon + " " + G.MENU_BY_ID[ev.itemId].name + " is ready on the tray!");
      } else if (ev.type === "left") {
        grumble();
        floaters.push({ x: SEAT_X[ev.seat], y: 300, text: "💢 " + ev.name + " left!", life: 1.8, color: "#c0392b" });
        say(ev.name + " waited too long and stormed off. " + heartsText());
      } else if (ev.type === "dayEnd" || ev.type === "gameOver") {
        var s = G.daySummary(state);
        if (s.totalCoins > best) {
          best = s.totalCoins;
          try { localStorage.setItem("chai-dhaba-best", String(best)); } catch (e) {}
        }
        els.overlayTitle.textContent = ev.type === "gameOver"
          ? "The dhaba shutters come down…"
          : (s.goalMet ? "🎉 Day " + s.day + " goal smashed!" : "Day " + s.day + " is done");
        els.overlayText.textContent =
          "Earned Rs " + s.coins + " today (goal Rs " + s.goal + ") · Total Rs " + s.totalCoins +
          " · Served " + s.served + " · Lost " + s.lost + " · Best combo x" + s.bestCombo +
          (ev.type === "dayEnd" && s.goalMet ? " · A heart is restored for tomorrow." : "");
        els.nextDay.disabled = ev.type === "gameOver";
        els.overlay.style.display = "flex";
      }
    });
  }

  // ---------- drawing ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawScene(now) {
    // Dusk sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#2c2a4a");
    sky.addColorStop(0.45, "#7b3f61");
    sky.addColorStop(0.75, "#e08e45");
    sky.addColorStop(1, "#f2c078");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Low sun and distant rooftops
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath(); ctx.arc(830, 150, 42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(44,42,74,0.85)";
    [[0, 210, 130, 90], [120, 235, 90, 65], [700, 225, 110, 75], [800, 200, 160, 100]].forEach(function (b) {
      ctx.fillRect(b[0], b[1], b[2], b[3]);
    });
    ctx.fillStyle = "#ffe9a8";
    for (var wi = 0; wi < 26; wi++) {
      var wx = (wi * 173) % W, wy = 225 + ((wi * 57) % 60);
      if (wx > 200 && wx < 700) continue;
      ctx.fillRect(wx, wy, 7, 9);
    }

    // Ground
    ctx.fillStyle = "#5d4037";
    ctx.fillRect(0, 452, W, H - 452);
    ctx.fillStyle = "#6d4c41";
    ctx.fillRect(0, 452, W, 8);

    // Dhaba back wall
    ctx.fillStyle = "#f7e3c3";
    ctx.fillRect(70, 150, 820, 310);
    ctx.fillStyle = "#e8cf9f";
    ctx.fillRect(70, 150, 820, 14);
    // Truck-art style painted border
    var borderColors = ["#c0392b", "#d4ac0d", "#1e8449", "#2471a3"];
    for (var bi = 0; bi < 41; bi++) {
      ctx.fillStyle = borderColors[bi % 4];
      ctx.beginPath();
      ctx.arc(82 + bi * 20, 178, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Striped awning with scalloped edge
    for (var ai = 0; ai < 16; ai++) {
      ctx.fillStyle = ai % 2 ? "#fdf6e3" : "#1e8449";
      ctx.beginPath();
      ctx.moveTo(50 + ai * 54, 96);
      ctx.lineTo(104 + ai * 54, 96);
      ctx.lineTo(116 + ai * 54, 150);
      ctx.lineTo(38 + ai * 54, 150);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.arc(65 + ai * 54, 150, 27, 0, Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = "#145a32";
    ctx.fillRect(44, 88, 872, 10);

    // Sign board
    ctx.fillStyle = "#7b241c";
    roundRect(300, 104, 360, 44, 10); ctx.fill();
    ctx.strokeStyle = "#f9e79f"; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "#fdebd0";
    ctx.font = "bold 27px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("☕ CHAI DHABA ☕", 480, 135);

    // String lights
    for (var li = 0; li < 24; li++) {
      var lx = 60 + li * 37;
      var ly = 196 + Math.sin(li * 0.9) * 7;
      var tw = 0.65 + 0.35 * Math.sin(now / 300 + li * 1.7);
      ctx.strokeStyle = "rgba(60,40,20,0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(lx - 18, ly - 12); ctx.quadraticCurveTo(lx, ly + 4, lx + 18, ly - 12); ctx.stroke();
      ctx.fillStyle = "rgba(255,214,120," + tw.toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(lx, ly, 5.5, 0, Math.PI * 2); ctx.fill();
    }

    // Menu board on the wall
    ctx.fillStyle = "#263238";
    roundRect(92, 222, 168, 150, 8); ctx.fill();
    ctx.strokeStyle = "#a1887f"; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = "#ffe082";
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText("MENU", 176, 248);
    ctx.font = "14px Georgia, serif";
    ctx.textAlign = "left";
    G.MENU.forEach(function (m, i) {
      ctx.fillStyle = "#eceff1";
      ctx.fillText(m.icon + " " + m.name, 104, 274 + i * 17);
      ctx.fillStyle = "#ffe082";
      ctx.fillText(String(m.price), 226, 274 + i * 17);
    });
    ctx.textAlign = "center";

    // Kettle on the stove with steam
    ctx.fillStyle = "#37474f";
    roundRect(700, 356, 150, 60, 8); ctx.fill();
    [728, 775, 822].forEach(function (bx, i) {
      var lit = state.cooking.length > i;
      ctx.fillStyle = lit ? "#e67e22" : "#263238";
      ctx.beginPath(); ctx.arc(bx, 368, 15, 0, Math.PI * 2); ctx.fill();
      if (lit) {
        ctx.fillStyle = "#f5b041";
        ctx.beginPath(); ctx.arc(bx, 368, 8 + Math.sin(now / 90 + i) * 2, 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.fillStyle = "#b0bec5";
    ctx.beginPath(); ctx.arc(775, 330, 30, Math.PI, 0); ctx.fill();
    ctx.fillRect(745, 330, 60, 22);
    ctx.strokeStyle = "#78909c"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(803, 322); ctx.quadraticCurveTo(828, 308, 834, 292); ctx.stroke();
    ctx.beginPath(); ctx.arc(775, 306, 17, Math.PI, 0); ctx.stroke();
    if (Math.random() < 0.35) {
      steam.push({ x: 834 + (Math.random() * 8 - 4), y: 288, r: 4 + Math.random() * 5, life: 1 });
    }
    steam = steam.filter(function (p) { return p.life > 0; });
    steam.forEach(function (p) {
      p.y -= 0.7; p.x += Math.sin(now / 400 + p.r) * 0.4; p.r += 0.12; p.life -= 0.012;
      ctx.fillStyle = "rgba(255,255,255," + (0.45 * p.life).toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    });

    // Counter
    ctx.fillStyle = "#8d6e63";
    ctx.fillRect(70, 416, 820, 44);
    ctx.fillStyle = "#a1887f";
    ctx.fillRect(70, 416, 820, 10);
    for (var pi = 0; pi < 12; pi++) {
      ctx.fillStyle = borderColors[pi % 4];
      ctx.fillRect(86 + pi * 68, 434, 44, 7);
    }
    // Tray of ready items on the counter
    ctx.fillStyle = "#d7ccc8";
    roundRect(300, 398, 360, 20, 8); ctx.fill();
    ctx.font = "19px sans-serif";
    state.tray.forEach(function (id, i) {
      ctx.fillText(G.MENU_BY_ID[id].icon, 330 + i * 43, 415);
    });
    if (!state.tray.length) {
      ctx.fillStyle = "#8d6e63";
      ctx.font = "13px Georgia, serif";
      ctx.fillText("tray — cook from the menu below", 480, 412);
    }

    // Customers at their seats
    state.seats.forEach(function (c, i) {
      var x = SEAT_X[i];
      // charpai-style seat
      ctx.fillStyle = "#6d4c41";
      ctx.fillRect(x - 52, 470, 104, 10);
      ctx.fillRect(x - 46, 480, 8, 26);
      ctx.fillRect(x + 38, 480, 8, 26);
      ctx.fillStyle = "#c0392b";
      for (var si = 0; si < 6; si++) ctx.fillRect(x - 50 + si * 17, 462, 9, 9);
      if (!c) return;
      var bob = Math.sin(now / 350 + i * 2.1) * 2.5;
      var frac = Math.max(0, c.patience / c.maxPatience);
      // body
      ctx.fillStyle = c.outfit;
      roundRect(x - 30, 392 + bob, 60, 74, 18); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(x - 30, 420 + bob, 60, 7);
      // head
      ctx.fillStyle = "#e8b08a";
      ctx.beginPath(); ctx.arc(x, 368 + bob, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#2b2118";
      ctx.beginPath(); ctx.arc(x, 358 + bob, 24, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
      // face: smile fades as patience drains
      ctx.fillStyle = "#2b2118";
      ctx.beginPath(); ctx.arc(x - 8, 368 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 8, 368 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#2b2118"; ctx.lineWidth = 2.4;
      ctx.beginPath();
      if (frac > 0.45) ctx.arc(x, 376 + bob, 9, Math.PI * 0.15, Math.PI * 0.85);
      else if (frac > 0.22) { ctx.moveTo(x - 8, 382 + bob); ctx.lineTo(x + 8, 382 + bob); }
      else ctx.arc(x, 390 + bob, 9, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      // order bubble
      var bw = 46 + c.order.length * 34;
      ctx.fillStyle = "#ffffff";
      roundRect(x - bw / 2, 262 + bob, bw, 52, 14); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 9, 314 + bob); ctx.lineTo(x + 9, 314 + bob); ctx.lineTo(x, 330 + bob);
      ctx.closePath(); ctx.fill();
      ctx.font = "25px sans-serif";
      c.order.forEach(function (id, oi) {
        ctx.fillText(G.MENU_BY_ID[id].icon, x - bw / 2 + 30 + oi * 34, 297 + bob);
      });
      // patience bar
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      roundRect(x - 44, 322 + bob, 88, 9, 4); ctx.fill();
      ctx.fillStyle = frac > 0.5 ? "#27ae60" : frac > 0.25 ? "#f1c40f" : "#e74c3c";
      if (frac > 0) { roundRect(x - 44, 322 + bob, 88 * frac, 9, 4); ctx.fill(); }
      // name tag
      ctx.fillStyle = "#4e342e";
      ctx.font = "bold 14px Georgia, serif";
      ctx.fillText(c.name, x, 452 + bob);
    });

    // Potted plants
    [96, 864].forEach(function (px) {
      ctx.fillStyle = "#a0522d";
      ctx.beginPath();
      ctx.moveTo(px - 20, 500); ctx.lineTo(px + 20, 500); ctx.lineTo(px + 14, 534); ctx.lineTo(px - 14, 534);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#1e8449"; ctx.lineWidth = 5;
      for (var li2 = -2; li2 <= 2; li2++) {
        ctx.beginPath();
        ctx.moveTo(px, 502);
        ctx.quadraticCurveTo(px + li2 * 14, 470, px + li2 * 20, 448 + Math.abs(li2) * 8);
        ctx.stroke();
      }
    });

    // Floating payment texts
    floaters = floaters.filter(function (f) { return f.life > 0; });
    floaters.forEach(function (f) {
      f.y -= 0.9; f.life -= 0.016;
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.font = "bold 24px Georgia, serif";
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    });
  }

  var last = null;
  var refreshTimer = 0;
  function frame(now) {
    if (last == null) last = now;
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    G.tick(state, dt);
    handleEvents();
    drawScene(now);
    refreshTimer -= dt;
    if (refreshTimer <= 0) { refresh(); refreshTimer = 0.15; }
    requestAnimationFrame(frame);
  }

  say("Welcome to the dhaba! Cook what customers order, then tap Serve before patience runs out.");
  refresh();
  requestAnimationFrame(frame);
})();
