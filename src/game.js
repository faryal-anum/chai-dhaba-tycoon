// Chai Dhaba Tycoon — pure game logic. No DOM, so it is unit tested directly.
// Works in the browser (window.DhabaGame) and in Node (module.exports).
(function (global) {
  "use strict";

  // Deterministic RNG so a seed always produces the same rush of customers.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The menu board. Prices in rupees, prepSec is how long the station is busy.
  var MENU = [
    { id: "chai",     name: "Masala Chai",   icon: "☕", price: 60,  prepSec: 2.0, station: "kettle" },
    { id: "samosa",   name: "Samosa",        icon: "🥟", price: 50,  prepSec: 2.6, station: "fryer" },
    { id: "paratha",  name: "Aloo Paratha",  icon: "🫓", price: 150, prepSec: 4.2, station: "tawa" },
    { id: "bun",      name: "Bun Kebab",     icon: "🍔", price: 180, prepSec: 4.8, station: "tawa" },
    { id: "pakora",   name: "Pakora Plate",  icon: "🍟", price: 120, prepSec: 3.4, station: "fryer" },
    { id: "kashmiri", name: "Kashmiri Chai", icon: "🌸", price: 200, prepSec: 5.2, station: "kettle" }
  ];
  var MENU_BY_ID = {};
  MENU.forEach(function (m) { MENU_BY_ID[m.id] = m; });

  var CUSTOMER_NAMES = [
    "Ahmed", "Fatima", "Bilal", "Ayesha", "Usman", "Zainab", "Hamza", "Maryam",
    "Ali", "Hira", "Omar", "Noor", "Saad", "Iqra", "Talha", "Mahnoor"
  ];
  var OUTFITS = ["#c0392b", "#2471a3", "#1e8449", "#7d3c98", "#ca6f1e", "#148f77", "#b03a5b", "#2e4053"];

  var SEATS = 4;
  var DAY_SECONDS = 90;
  var MAX_COOKING = 3;      // three burners on the stove
  var MAX_TRAY = 8;         // ready items waiting on the counter tray
  var MAX_HEARTS = 3;

  function dayGoal(day) { return 650 + (day - 1) * 300; }
  function spawnInterval(day) { return Math.max(3.2, 7.5 - (day - 1) * 0.7); }
  function basePatience(day) { return Math.max(22, 40 - (day - 1) * 2.5); }

  // Bigger orders as the days (and your reputation) grow.
  function orderSize(rng, day) {
    var r = rng();
    var twoChance = Math.min(0.55, 0.3 + (day - 1) * 0.06);
    var threeChance = Math.min(0.3, 0.05 + (day - 1) * 0.05);
    if (r < threeChance) return 3;
    if (r < threeChance + twoChance) return 2;
    return 1;
  }

  function makeCustomer(rng, day, id) {
    var size = orderSize(rng, day);
    var order = [];
    for (var i = 0; i < size; i++) {
      // Chai is the house special: it shows up in orders more often.
      var pick = rng() < 0.34 ? MENU[0] : MENU[Math.floor(rng() * MENU.length)];
      order.push(pick.id);
    }
    var patience = basePatience(day) + rng() * 10;
    return {
      id: id,
      name: CUSTOMER_NAMES[Math.floor(rng() * CUSTOMER_NAMES.length)],
      outfit: OUTFITS[Math.floor(rng() * OUTFITS.length)],
      order: order,
      patience: patience,
      maxPatience: patience,
      arrivedAt: 0
    };
  }

  function createGame(seed, day) {
    day = day || 1;
    var rng = mulberry32(seed == null ? 20261231 : seed);
    var state = {
      seed: seed == null ? 20261231 : seed,
      rng: rng,
      day: day,
      status: "playing",          // playing | dayEnd | gameOver
      elapsed: 0,
      timeLeft: DAY_SECONDS,
      coins: 0,                   // earned today
      totalCoins: 0,              // earned across all days
      hearts: MAX_HEARTS,
      combo: 0,
      bestCombo: 0,
      served: 0,
      lost: 0,
      goal: dayGoal(day),
      seats: [null, null, null, null],
      tray: [],                   // ready item ids
      cooking: [],                // { itemId, doneAt }
      spawnTimer: 0.4,            // first customer arrives almost at once
      nextCustomerId: 1,
      events: []                  // drained by the renderer each frame
    };
    return state;
  }

  function orderValue(order) {
    return order.reduce(function (sum, id) { return sum + MENU_BY_ID[id].price; }, 0);
  }

  // Happy customers tip up to 40% of the bill, rounded to the nearest 5 rupees.
  function tipFor(customer) {
    var frac = Math.max(0, customer.patience / customer.maxPatience);
    return Math.round((orderValue(customer.order) * 0.4 * frac) / 5) * 5;
  }

  function missingItems(state, customer) {
    var have = {};
    state.tray.forEach(function (id) { have[id] = (have[id] || 0) + 1; });
    var missing = [];
    customer.order.forEach(function (id) {
      if (have[id] > 0) have[id]--;
      else missing.push(id);
    });
    return missing;
  }

  function canServe(state, seatIndex) {
    var c = state.seats[seatIndex];
    return !!c && state.status === "playing" && missingItems(state, c).length === 0;
  }

  function startCooking(state, itemId) {
    if (state.status !== "playing") return { ok: false, reason: "not-playing" };
    var item = MENU_BY_ID[itemId];
    if (!item) return { ok: false, reason: "unknown-item" };
    if (state.cooking.length >= MAX_COOKING) return { ok: false, reason: "stove-full" };
    if (state.tray.length + state.cooking.length >= MAX_TRAY) return { ok: false, reason: "tray-full" };
    state.cooking.push({ itemId: itemId, doneAt: state.elapsed + item.prepSec });
    return { ok: true, item: item };
  }

  function serveCustomer(state, seatIndex) {
    var c = state.seats[seatIndex];
    if (!c) return { ok: false, reason: "empty-seat" };
    if (state.status !== "playing") return { ok: false, reason: "not-playing" };
    var missing = missingItems(state, c);
    if (missing.length) return { ok: false, reason: "missing", missing: missing };

    c.order.forEach(function (id) {
      state.tray.splice(state.tray.indexOf(id), 1);
    });
    var bill = orderValue(c.order);
    var tip = tipFor(c);
    var comboBonus = Math.min(80, state.combo * 10);
    var payment = bill + tip + comboBonus;
    state.coins += payment;
    state.totalCoins += payment;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.served += 1;
    state.seats[seatIndex] = null;
    state.events.push({ type: "served", seat: seatIndex, payment: payment, tip: tip, name: c.name });
    return { ok: true, bill: bill, tip: tip, comboBonus: comboBonus, payment: payment, name: c.name };
  }

  function tick(state, dt) {
    if (state.status !== "playing" || dt <= 0) return state;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, DAY_SECONDS - state.elapsed);

    // Finished dishes land on the tray.
    for (var i = state.cooking.length - 1; i >= 0; i--) {
      if (state.cooking[i].doneAt <= state.elapsed) {
        var done = state.cooking.splice(i, 1)[0];
        state.tray.push(done.itemId);
        state.events.push({ type: "ready", itemId: done.itemId });
      }
    }

    // New customers take any free seat.
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      var free = state.seats.indexOf(null);
      if (free !== -1) {
        var c = makeCustomer(state.rng, state.day, state.nextCustomerId++);
        c.arrivedAt = state.elapsed;
        state.seats[free] = c;
        state.events.push({ type: "arrived", seat: free, name: c.name });
      }
      state.spawnTimer = spawnInterval(state.day) * (0.75 + state.rng() * 0.5);
    }

    // Patience runs out: the customer storms off and a heart is lost.
    for (var s = 0; s < SEATS; s++) {
      var cust = state.seats[s];
      if (!cust) continue;
      cust.patience -= dt;
      if (cust.patience <= 0) {
        state.seats[s] = null;
        state.lost += 1;
        state.combo = 0;
        state.hearts -= 1;
        state.events.push({ type: "left", seat: s, name: cust.name });
        if (state.hearts <= 0) {
          state.status = "gameOver";
          state.events.push({ type: "gameOver" });
          return state;
        }
      }
    }

    if (state.timeLeft <= 0) {
      state.status = "dayEnd";
      state.events.push({ type: "dayEnd", goalMet: state.coins >= state.goal });
    }
    return state;
  }

  // Carry earnings and reputation into a busier tomorrow.
  function nextDay(state) {
    var goalMet = state.coins >= state.goal;
    var fresh = createGame(state.seed + state.day * 7919, state.day + 1);
    fresh.totalCoins = state.totalCoins;
    fresh.served = state.served;
    fresh.lost = state.lost;
    fresh.bestCombo = state.bestCombo;
    fresh.hearts = Math.min(MAX_HEARTS, state.hearts + (goalMet ? 1 : 0));
    return fresh;
  }

  function daySummary(state) {
    return {
      day: state.day,
      coins: state.coins,
      goal: state.goal,
      goalMet: state.coins >= state.goal,
      served: state.served,
      lost: state.lost,
      bestCombo: state.bestCombo,
      totalCoins: state.totalCoins,
      hearts: state.hearts,
      status: state.status
    };
  }

  var api = {
    MENU: MENU, MENU_BY_ID: MENU_BY_ID, SEATS: SEATS,
    DAY_SECONDS: DAY_SECONDS, MAX_COOKING: MAX_COOKING, MAX_TRAY: MAX_TRAY,
    MAX_HEARTS: MAX_HEARTS,
    mulberry32: mulberry32, dayGoal: dayGoal, spawnInterval: spawnInterval,
    basePatience: basePatience, orderSize: orderSize, makeCustomer: makeCustomer,
    createGame: createGame, orderValue: orderValue, tipFor: tipFor,
    missingItems: missingItems, canServe: canServe, startCooking: startCooking,
    serveCustomer: serveCustomer, tick: tick, nextDay: nextDay, daySummary: daySummary
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.DhabaGame = api;
})(typeof window !== "undefined" ? window : globalThis);
