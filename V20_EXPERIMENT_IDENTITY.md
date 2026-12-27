# BowlingLab V20 — Experiment Identity & Immutable Snapshot Architecture

## 1. Purpose (Resolving Critical Defect 2)
In V19, completing a nominal Config F Monte Carlo run and then running a fault experiment could allow the Engineering Report to display the older nominal pass rate labelled as `MATCHED`.

In V20, `src/validation/snapshotManager.ts` enforces strict **immutable experiment identity** across every simulation, Monte Carlo batch, ANSYS import, history row, export, and report.

## 2. Canonical Identity Fields
Every `ExperimentSnapshot` carries:
- `experimentId` (unique UUID) and optional `parentExperimentId`
- `softwareVersion` (`20.0.0`), `solverVersion` (`rk2-3dof-v20.0`), `cadRevision` (`v20-cad-r1`), `acceptanceRevision` (`v20-acc-r1`)
- `configKey`, `controllerId`, `faultModel`, `pitchCondition`
- Complete effective `params` (post base → preset → pitch → user overrides → fault resolution)
- `uncertainty`, `zeroUncertainty`, `seed`, `sampleCount`, `targetX`, `targetY`, `targetRadiusM`, `dt`
- `inputFingerprint` (dual FNV-1a hex digest over the **complete** canonical sorted JSON input state)
- `loadHistoryFingerprint` (`LH-<hex>` digest over structural mass, link geometry, motor, and fault state)

## 3. Hard Integrity Guarantees
1. **Zero Fingerprint Overwriting**: Neither `ResearchWorkbench` nor `snapshotManager` ever mutates `summary.inputFingerprint` to force attachment onto another snapshot.
2. **Exact-Match Attachment**: `attachMonteCarloToSnapshot()` accepts a `MonteCarloSummary` **only** when `inputFingerprint`, `configKey`, and `controllerId` match identically.
3. **Raw Overrides Separation**: `ResearchWorkbench` receives raw `userOverrides` and `presetId` separately from resolved `activeSnapshot.params`, preventing double-application of fault multipliers (e.g. `motorThermalDerate` `0.82×`).
4. **Worker Cancellation & Late-Message Rejection**: `monteCarlo.worker.ts` tracks `activeRunId` and `cancelledSet`, ignoring obsolete or cancelled responses cleanly.
5. **Single-Record Reports**: `ReportModal` reads deterministic release, effective parameters, faults, pitch condition, Wilson 95% CI, ANSYS status, and metadata from **one** explicitly selected `ExperimentSnapshot`.
