const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../src/game.js");

function seatCustomer(state, seat, order, patience) {
  const c = {
    id: 99, name: "Test", outfit: "#000", order: order.slice(),
    patience: patience == null ? 40 : patience,
    maxPatience: 40, arrivedAt: 0
  };
  state.seats[seat] = c;
  return c;
}

test("menu has six priced items with prep times", () => {
  assert.equal(G.MENU.length, 6);
  for (const m of G.MENU) {
    assert.ok(m.price > 0, m.id);
    assert.ok(m.prepSec > 0, m.id);
    assert.ok(m.icon.length > 0, m.id);
  }
});

test("seeded games produce identical customer rushes", () => {
  const a = G.createGame(42, 1);
  const b = G.createGame(42, 1);
  for (let i = 0; i < 40; i++) { G.tick(a, 0.5); G.tick(b, 0.5); }
  const names = (s) => s.seats.map((c) => (c ? c.name + ":" + c.order.join(",") : "-")).join("|");
  assert.equal(names(a), names(b));
});

test("first customer arrives quickly and takes a seat", () => {
  const s = G.createGame(7, 1);
  G.tick(s, 0.6);
  assert.ok(s.seats.some(Boolean));
  assert.ok(s.events.some((e) => e.type === "arrived"));
});

test("cooking respects the three-burner stove limit", () => {
  const s = G.createGame(7, 1);
  assert.equal(G.startCooking(s, "chai").ok, true);
  assert.equal(G.startCooking(s, "samosa").ok, true);
  assert.equal(G.startCooking(s, "pakora").ok, true);
  const fourth = G.startCooking(s, "chai");
  assert.equal(fourth.ok, false);
  assert.equal(fourth.reason, "stove-full");
});

test("unknown items cannot be cooked", () => {
  const s = G.createGame(7, 1);
  assert.equal(G.startCooking(s, "pizza").ok, false);
});

test("finished dishes land on the tray after their prep time", () => {
  const s = G.createGame(7, 1);
  G.startCooking(s, "chai"); // 2.0s
  G.tick(s, 1.9);
  assert.equal(s.tray.length, 0);
  G.tick(s, 0.2);
  assert.deepEqual(s.tray, ["chai"]);
  assert.ok(s.events.some((e) => e.type === "ready" && e.itemId === "chai"));
});

test("tray capacity blocks over-cooking", () => {
  const s = G.createGame(7, 1);
  s.tray = Array(G.MAX_TRAY).fill("chai");
  const res = G.startCooking(s, "chai");
  assert.equal(res.ok, false);
  assert.equal(res.reason, "tray-full");
});

test("order value sums menu prices", () => {
  assert.equal(G.orderValue(["chai", "samosa"]), 110);
  assert.equal(G.orderValue(["kashmiri", "bun", "paratha"]), 530);
});

test("tip scales with remaining patience and rounds to 5", () => {
  const happy = seatCustomer(G.createGame(1, 1), 0, ["chai", "paratha"], 40);
  assert.equal(G.tipFor(happy), 85); // 40% of 210 = 84 -> 85
  const half = { ...happy, patience: 20 };
  assert.equal(G.tipFor(half), 40); // 20% of 210 = 42 -> 40
  const furious = { ...happy, patience: 0 };
  assert.equal(G.tipFor(furious), 0);
});

test("missing items account for duplicates in the order", () => {
  const s = G.createGame(1, 1);
  const c = seatCustomer(s, 0, ["chai", "chai", "samosa"]);
  s.tray = ["chai", "samosa"];
  assert.deepEqual(G.missingItems(s, c), ["chai"]);
  assert.equal(G.canServe(s, 0), false);
  s.tray.push("chai");
  assert.equal(G.canServe(s, 0), true);
});

test("serving pays bill + tip, consumes the tray and builds combo", () => {
  const s = G.createGame(1, 1);
  seatCustomer(s, 2, ["chai", "samosa"], 40);
  s.tray = ["chai", "samosa", "pakora"];
  const res = G.serveCustomer(s, 2);
  assert.equal(res.ok, true);
  assert.equal(res.bill, 110);
  assert.equal(res.tip, 45); // 40% of 110 = 44 -> 45
  assert.equal(res.payment, 155);
  assert.equal(s.coins, 155);
  assert.equal(s.totalCoins, 155);
  assert.deepEqual(s.tray, ["pakora"]);
  assert.equal(s.seats[2], null);
  assert.equal(s.combo, 1);
  assert.equal(s.served, 1);
});

test("combo bonus grows with consecutive serves and caps at 80", () => {
  const s = G.createGame(1, 1);
  s.combo = 3;
  seatCustomer(s, 0, ["chai"], 0); // no tip, isolate the bonus
  s.tray = ["chai"];
  assert.equal(G.serveCustomer(s, 0).comboBonus, 30);
  s.combo = 20;
  seatCustomer(s, 0, ["chai"], 0);
  s.tray = ["chai"];
  assert.equal(G.serveCustomer(s, 0).comboBonus, 80);
});

test("serving without the full order fails and names what is missing", () => {
  const s = G.createGame(1, 1);
  seatCustomer(s, 1, ["bun", "chai"]);
  s.tray = ["chai"];
  const res = G.serveCustomer(s, 1);
  assert.equal(res.ok, false);
  assert.deepEqual(res.missing, ["bun"]);
  assert.equal(s.coins, 0);
  assert.ok(s.seats[1], "customer stays seated");
});

test("an impatient customer leaves, costing a heart and the combo", () => {
  const s = G.createGame(1, 1);
  s.combo = 5;
  seatCustomer(s, 0, ["chai"], 0.4);
  s.spawnTimer = 999;
  G.tick(s, 0.5);
  assert.equal(s.seats[0], null);
  assert.equal(s.lost, 1);
  assert.equal(s.hearts, G.MAX_HEARTS - 1);
  assert.equal(s.combo, 0);
  assert.ok(s.events.some((e) => e.type === "left"));
});

test("losing the last heart ends the game", () => {
  const s = G.createGame(1, 1);
  s.hearts = 1;
  seatCustomer(s, 3, ["chai"], 0.1);
  s.spawnTimer = 999;
  G.tick(s, 0.2);
  assert.equal(s.status, "gameOver");
});

test("the day ends when the clock runs out", () => {
  const s = G.createGame(1, 1);
  s.spawnTimer = 999;
  G.tick(s, G.DAY_SECONDS + 1);
  assert.equal(s.status, "dayEnd");
  assert.equal(s.timeLeft, 0);
});

test("later days are busier: higher goal, faster spawns, less patience", () => {
  assert.ok(G.dayGoal(3) > G.dayGoal(1));
  assert.ok(G.spawnInterval(5) < G.spawnInterval(1));
  assert.ok(G.basePatience(5) < G.basePatience(1));
  assert.ok(G.spawnInterval(30) >= 3.2);
  assert.ok(G.basePatience(30) >= 22);
});

test("next day carries earnings and restores a heart when the goal was met", () => {
  const s = G.createGame(1, 1);
  s.coins = s.goal + 50;
  s.totalCoins = 900;
  s.hearts = 2;
  s.served = 12;
  s.status = "dayEnd";
  const tomorrow = G.nextDay(s);
  assert.equal(tomorrow.day, 2);
  assert.equal(tomorrow.totalCoins, 900);
  assert.equal(tomorrow.served, 12);
  assert.equal(tomorrow.hearts, 3);
  assert.equal(tomorrow.coins, 0);
  assert.equal(tomorrow.status, "playing");
});

test("missing the goal does not restore a heart", () => {
  const s = G.createGame(1, 1);
  s.coins = 10;
  s.hearts = 2;
  s.status = "dayEnd";
  assert.equal(G.nextDay(s).hearts, 2);
});

test("customers order one to three real menu items", () => {
  const rng = G.mulberry32(123);
  for (let i = 0; i < 200; i++) {
    const c = G.makeCustomer(rng, 4, i);
    assert.ok(c.order.length >= 1 && c.order.length <= 3);
    for (const id of c.order) assert.ok(G.MENU_BY_ID[id], id);
    assert.ok(c.patience > 0);
    assert.ok(c.name.length > 0);
  }
});

test("a full simulated day with an auto-cook bot earns real money", () => {
  const s = G.createGame(20261231, 1);
  for (let t = 0; t < G.DAY_SECONDS * 4 && s.status === "playing"; t++) {
    // Bot: cook whatever seated customers still need, serve when possible.
    for (let seat = 0; seat < G.SEATS; seat++) {
      if (G.canServe(s, seat)) G.serveCustomer(s, seat);
    }
    const needed = [];
    s.seats.forEach((c) => { if (c) needed.push(...G.missingItems(s, c)); });
    const cookingIds = s.cooking.map((c) => c.itemId);
    for (const id of needed) {
      const idx = cookingIds.indexOf(id);
      if (idx !== -1) { cookingIds.splice(idx, 1); continue; }
      G.startCooking(s, id);
    }
    G.tick(s, 0.25);
  }
  assert.ok(s.served >= 5, "bot served " + s.served);
  assert.ok(s.coins > 400, "bot earned Rs " + s.coins);
});
