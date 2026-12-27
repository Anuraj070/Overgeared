# BowlingLab V22 — Actuator Catalog, Motor Health & Energy Audit

## 1. Manufacturer-Grounded Actuator Specifications (`src/actuators/motorDatabase.ts`)

| Model | Role | Configs | Rated / Peak Torque | Rated / Max RPM | Rated / Peak Current | Rotor Inertia `J_r` | Winding R | Datasheet Source |
|---|---|---|---:|---:|---:|---:|---|---|
| **StepperOnline 34HS59-6004D-E1000** | Shoulder | A | 4.0 / 6.3 N·m* | 300 / 1200 | 6.0 / 10.0 A | `4.0 × 10⁻⁴ kg·m²` | 0.60 Ω (`MANUFACTURER`) | [StepperOnline PDF](https://www.omc-stepperonline.com/download/34HS59-6004D-E1000_Torque_Curve.pdf) |
| **Mitsubishi HG-JR703** (7 kW) | Shoulder | B, D, E, F | 22.3 / 66.8 N·m | 3000 / 5000 | 34.0 / 103.0 A | `43.3 × 10⁻⁴ kg·m²` | 0.095 Ω (**`ASSUMED`**) | [MELSERVO-J4 Catalog](https://dl.mitsubishielectric.com/dl/fa/document/catalog/servo/l03058/l03058eng.pdf) |
| **Mitsubishi HG-KR43** (400 W) | Wrist | B, D, E, F | 1.3 / 4.5 N·m | 3000 / 6000 | 2.6 / 9.1 A | `0.371 × 10⁻⁴ kg·m²` | 0.95 Ω (**`ASSUMED`**) | MELSERVO-J4 L(NA)03058ENG |
| **Mitsubishi HG-KR23** (200 W) | Gate | D, E, F | 0.64 / 2.2 N·m | 3000 / 6000 | 1.3 / 4.6 A | `0.221 × 10⁻⁴ kg·m²` | 2.0 Ω (**`ASSUMED`**) | MELSERVO-J4 L(NA)03058ENG |
| **Mitsubishi HG-KR13** (100 W) | Gate | B | 0.32 / 1.1 N·m | 3000 / 6000 | 0.8 / 2.5 A | `0.0777 × 10⁻⁴ kg·m²` | 2.0 Ω (**`ASSUMED`**) | MELSERVO-J4 L(NA)03058ENG |

*\*Dynamic 0.70 safety factor applied to 9.0 N·m holding torque for the closed-loop stepper.*

## 2. Explicit `ASSUMED` & Unverified Quantities

- **Winding Phase Resistance (`R_wind`):** Mitsubishi catalog sheets omit exact phase-to-phase resistance for HG-JR703 / HG-KR43 / HG-KR23 / HG-KR13; modelled resistances are explicitly flagged with **`R_wind ASSUMED`** badges inside the V22 Motor Health dashboard.
- **Lumped Thermal RC Model:** `τ_thermal = 160 s` (shoulder), `90 s` (wrist), `60 s` (gate) and thermal capacities (`800 / 100 / 35 J/K`) are simplified first-order estimates used to compute `thermalMarginC` and `sustainableBallsPerMin`. Verify via hardware thermocouple soak tests before physical deployment.
- **Remote Actuation Assumption:** Wrist and thumb-gate servos are assumed pedestal-mounted (via belt/cable transmission) so moving distal masses stay `0.170 kg` (wrist) and `0.0328 kg` (gate).

## 3. 7-Gate Acceptance Separation

V22 never merges release accuracy, motor feasibility, thermal limits, and FEA status into a single misleading badge. Every simulated configuration reports:
1. `ballReleased`
2. `targetVelocityAchieved` (`±3%`)
3. `releaseAccuracyAchieved` (`±1°`, `Gate clear`, zero pre-release clip)
4. `actuatorFeasible` (torque-speed envelope & RMS duty)
5. `thermalFeasible` (steady-state winding temperature below derating ceiling)
6. `structurallyVerified` (**honestly `PENDING` / `false`** until real ANSYS FEA is imported & verified)
7. `overallCombinedAcceptance` (conjunction of gates 1–5; never `true` for Config C!)
