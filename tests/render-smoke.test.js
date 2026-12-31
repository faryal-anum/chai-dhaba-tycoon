// Headless smoke test: load game.js + app.js with a stub DOM/canvas and
// play the opening minute — cook, wait for the tray, serve — to prove the
// real drawing and input code runs end to end.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function makeEl() {
  return {
    textContent: "", innerHTML: "", className: "", disabled: false,
    value: "", style: {},
    listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    getAttribute(name) { return this[name] || ""; },
    getBoundingClientRect() { return { left: 0, width: 960 }; }
  };
}

test("app boots, draws the dhaba, cooks chai and serves a customer", () => {
  const drawCalls = { count: 0 };
  const gradient = { addColorStop() {} };
  const ctxStub = new Proxy({}, {
    get(target, prop) {
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => gradient;
      if (typeof prop === "string") return () => { drawCalls.count++; };
      return undefined;
    },
    set() { return true; }
  });

  const elements = {};
  const menuBtns = ["chai", "samosa", "paratha", "bun", "pakora", "kashmiri"].map((item) => {
    const el = makeEl();
    el["data-item"] = item;
    return el;
  });
  const canvas = makeEl();
  canvas.width = 960; canvas.height = 540;
  canvas.getContext = () => ctxStub;
  elements.game = canvas;

  let rafCallback = null;
  const sandbox = {
    console,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: {},
    requestAnimationFrame(fn) { rafCallback = fn; },
    setTimeout(fn) { fn(); return 0; },
    document: {
      getElementById(id) { return elements[id] || (elements[id] = makeEl()); },
      querySelectorAll(sel) { return sel === "[data-item]" ? menuBtns : []; },
      addEventListener() {}
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const root = path.join(__dirname, "..");
  vm.runInContext(fs.readFileSync(path.join(root, "src/game.js"), "utf8"), sandbox);
  vm.runInContext(fs.readFileSync(path.join(root, "src/app.js"), "utf8"), sandbox);

  const frame = (t) => { const fn = rafCallback; rafCallback = null; fn(t); };

  // Opening frames: the full scene draws and the first customer arrives.
  frame(0);
  frame(700);
  assert.ok(drawCalls.count > 200, `expected a full scene, got ${drawCalls.count} draw calls`);
  assert.match(elements.seat0Name.textContent, /Seat 1|^[A-Z]/);

  // Play like a real player: read the seat cards, cook only what seated
  // customers ordered (minus what is already on the tray), serve when ready.
  const NAME_TO_BTN = {
    "Masala Chai": 0, "Samosa": 1, "Aloo Paratha": 2,
    "Bun Kebab": 3, "Pakora Plate": 4, "Kashmiri Chai": 5
  };
  const ICON_TO_NAME = {
    "☕": "Masala Chai", "🥟": "Samosa", "🫓": "Aloo Paratha",
    "🍔": "Bun Kebab", "🍟": "Pakora Plate", "🌸": "Kashmiri Chai"
  };
  let t = 700;
  let served = false;
  for (let round = 0; round < 300 && !served; round++) {
    t += 100;
    frame(t);
    for (let seat = 0; seat < 4; seat++) {
      const serveBtn = elements["seat" + seat + "Serve"];
      if (serveBtn && !serveBtn.disabled && serveBtn.listeners.click) {
        serveBtn.listeners.click();
        served = true;
      }
    }
    if (served) break;
    const onTray = {};
    for (const icon of (elements.tray.textContent || "").split(" ")) {
      const name = ICON_TO_NAME[icon];
      if (name) onTray[name] = (onTray[name] || 0) + 1;
    }
    for (let seat = 0; seat < 4; seat++) {
      const orderText = elements["seat" + seat + "Order"].textContent || "";
      for (const name of Object.keys(NAME_TO_BTN)) {
        const wanted = orderText.split(name).length - 1;
        for (let i = 0; i < wanted; i++) {
          if (onTray[name] > 0) { onTray[name]--; continue; }
          const btn = menuBtns[NAME_TO_BTN[name]];
          if (!btn.disabled) { btn.listeners.click(); onTray[name] = (onTray[name] || 0) + 1; }
        }
      }
    }
  }
  assert.ok(served, "a customer should become servable");
  assert.match(elements.coins.textContent, /^Rs [1-9]\d*$/, "coins should have been earned");
  assert.match(elements.message.textContent, /paid Rs/);
});
