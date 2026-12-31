# Design notes — Chai Dhaba Tycoon

## The fantasy

Running the busiest roadside dhaba at dusk: string lights on, kettle steaming,
regulars settling onto charpai seats while orders stack up. The game is about
the warm chaos of hospitality under time pressure, not about spreadsheets.

## Core loop

1. A customer sits and shows an order (1–3 items) in a speech bubble.
2. The player cooks from a six-item menu on three burners; finished items wait
   on an eight-slot tray.
3. Serving a complete order pays the bill, plus a patience-scaled tip (up to
   40%, rounded to Rs 5) and a combo bonus for consecutive serves.
4. Patience reaching zero costs one of three hearts and resets the combo.
5. A 90-second day ends with a goal check; meeting the goal restores a heart,
   and the next day is busier on every axis.

## Tuning choices

- **Chai is the anchor.** It is the fastest item and appears in about a third of
  order slots, so the kettle is always relevant without dominating.
- **Price vs prep time is the strategy.** Kashmiri chai (Rs 200, 5.2 s) and bun
  kebab (Rs 180, 4.8 s) are worth cooking ahead; samosas (Rs 50, 2.6 s) are
  filler that keeps a seat happy.
- **Three burners, four seats** guarantees a queueing decision every few
  seconds: someone is always waiting on something.
- **Tips reward triage, not just speed.** Serving the reddest patience bar
  first protects hearts; serving the happiest first maximises tips. The combo
  bonus (Rs 10 per chain step, cap Rs 80) rewards keeping the rhythm.
- **Escalation is gentle but compounding:** goal +Rs 300/day, spawn interval
  shrinking toward 3.2 s, base patience shrinking toward 22 s, order sizes
  growing toward three items.

## Determinism

Customer arrivals, names, outfits and orders come from a seeded RNG
(mulberry32), so a seed always produces the same rush. That makes the logic
unit-testable — including a bot that plays a full day through the public API —
and leaves the door open to daily-seed challenges.

## Accessibility

Seat cards mirror the canvas (order, patience bar, Serve button) so the game
is fully playable without reading the artwork. Everything is keyboard
reachable: 1–6 cook, Q/W/E/R serve. Sound is optional and mutable.
