# BowlingLab V21 — Zero-Recompute Replay Architecture

- `src/experiments/recordedDelivery.ts` deeply freezes `RecordedDelivery` (including `records`, `flight`, `wicket`, `sampledInputs`, `effectiveParams`).
- Replaying Delivery #6 of a 6-ball over loads `recorded.result` directly — **zero calls to `simulateDelivery()`**.
- Verified live: Delivery #6 (`128.26 km/h`, `-2.58°`, `18.72 m`, `HIT off+middle`) replays identically (`REPLAY · BALL #6 · LOCKED`, `128.3 km/h`, `-2.58°`, `18.72 m`, `HIT · OFF+MIDDLE`) without incrementing the delivery counter.
- `Exit Replay` renders cleanly inside `BroadcastHud` (high-contrast red pill), preserving a single-row bottom dock.
