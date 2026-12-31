# ☕ Chai Dhaba Tycoon

**▶ Play now: https://faryal-anum.github.io/chai-dhaba-tycoon/**

A chai dhaba management game you can play in the browser, no install needed:
**three burners, four seats, ninety seconds of rush.** Customers order masala
chai, samosas, aloo parathas and bun kebabs; cook what they want before their
patience runs out, earn tips for fast service, and grow the dhaba day by day.

![Chai Dhaba Tycoon preview](assets/social-preview.png)

## How it plays

- **A real rush** — customers take one of four seats and show their order in a
  speech bubble. Their patience bar drains from green to red; lose three
  customers and the shutters come down.
- **Six menu items, three burners** — masala chai is fast and cheap, Kashmiri
  chai is slow and pays the most. The tray holds eight ready items, so cooking
  ahead is smart and over-cooking blocks the stove.
- **Tips and combos** — serve fast for a tip of up to 40% of the bill, and chain
  serves together for a growing combo bonus (capped at Rs 80).
- **Days that escalate** — every new day raises the earnings goal, brings
  customers faster, shortens patience and grows orders to three items. Hit the
  goal to restore a heart.
- Keyboard (**1–6** to cook, **Q/W/E/R** to serve), mouse and touch all work —
  you can also tap a customer on the canvas to serve them. Copy your score to
  share the challenge; your best total is saved in the browser.

## How it works

Plain canvas JavaScript, no libraries and no build step.

| File | Role |
| --- | --- |
| `src/game.js` | Pure logic: seeded customer rush, menu, cooking queue, patience, tips, combo, day progression. No DOM, unit tested directly. |
| `src/app.js` | Canvas renderer: dusk dhaba scene, striped awning, string lights, steaming kettle, animated customers with order bubbles, sound. |
| `index.html` / `styles.css` | The game page, HUD, seat cards and menu controls. |
| `tests/` | Node test suite (22 tests) including a headless render smoke test that cooks and serves a real customer through the UI code. |

## Run it locally

Open `index.html` in any browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Tests

```bash
node --test tests/game.test.js tests/render-smoke.test.js
```

22 tests cover seeded determinism, the three-burner limit, tray capacity, prep
timing, duplicate-item orders, tip maths, combo bonuses, patience and heart
loss, day-end and game-over states, day escalation, and a full simulated day
played by an auto-cook bot — plus a headless run of the real drawing code.

## License

MIT
