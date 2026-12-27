# BowlingLab V20 — Motor & Actuator Feasibility Assessment

## 1. Datasheet-Backed Actuator Models (`src/actuators/motorDatabase.ts`)
- **StepperOnline `34HS59-6004D-E1000` (Config A baseline)**: Official 60 V pull-out curve (`9.0 N·m` across `0–30 RPM`, tapering to `1.25 N·m` at `1200 RPM`). Under the overloaded `125 km/h` demand, Config A tops out at **`8.10 km/h`** with severe torque saturation and is classified `INFEASIBLE`.
- **Mitsubishi `HG-JR703` (Shoulder, Configs B/D/E/F)**: High-inertia 7 kW industrial servo driving the main arm through a `6:1` HTD reduction belt (`η = 0.92`). Reflected rotor inertia $N^2 J_{\text{rotor}}$ is accounted for in $M(q)$ and separated cleanly from tube root bending.
- **Mitsubishi `HG-KR43` / `HG-KR23` / `HG-KR13` (Wrist & Thumb Gate)**: Compact low-inertia servos actuating the wrist clevis and articulated thumb gate.

## 2. Shaft vs Joint Output Separation
Every actuator summary card in `EngineeringInspector` (`Motors` tab) reports:
- Motor shaft peak torque vs rated peak limit (`N·m`)
- Joint output torque (`N·m`)
- Cycle RMS duty vs continuous rated torque (`N·m`, `cycle = 10 s` default)
- Peak shaft RPM vs max rated RPM
- Peak phase current (`A`) and electrical power (`kW`)
- Pre-release torque saturation duration (`ms`) and estimated winding temperature (`°C`)

## 3. Classification & Thermal Derating Impact
Each actuator is classified as `WITHIN_MODELLED_LIMITS`, `MARGINAL`, `INFEASIBLE`, or `INSUFFICIENT_EVIDENCE`.
Under `motorThermalDerate` (`82%` current limit) in the 1,000-delivery MC study, Config F reliability drops from **`100.00%`** to **`1.30%`** (`987 / 1000` pre-release clipped), demonstrating honest sensitivity to winding temperature limits.
