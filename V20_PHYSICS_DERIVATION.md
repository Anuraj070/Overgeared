# BowlingLab V20 — Physics Derivation & Independent 3-DOF Verification

## 1. Coupled 3-DOF Forward Dynamics
The bowling machine mechanism solves coupled rigid-body equations of motion in SI units (`src/dynamics/forwardDynamics.ts`):

$$M(q)\ddot{q} + C(q,\dot{q})\dot{q} + G(q) + F(\dot{q}) = B\tau_{\text{joint}} + J^\top F_{\text{contact}}$$

- Generalized coordinates: $q = [q_0, q_1, q_2]^\top$ (shoulder arm, wrist clevis, articulated thumb gate).
- Mass matrix $M(q)$ includes main arm (`L = 0.710 m`, `ma = 0.457705 kg`), wrist cradle (`H = 0.090 m`, `mh = 0.170 kg`), thumb gate (`mt`), ball inertia during retention, and reflected motor rotor inertia $N^2 J_{\text{rotor}}$.
- Symmetry and positive-definiteness (Sylvester criterion) are verified numerically at runtime and covered in automated Vitest tests.
- Work-energy balance residual $W_{\text{in}} - \Delta E_{\text{sys}} - E_{\text{diss}}$ stays strictly below `1.0%` for all solved configs (`A`, `B`, `D`, `E`, `F`).

## 2. Contact Retention & Release Separation Law
The ball separates cleanly when normal/tangential pocket forces exceed retention or the gate opens beyond clearance:

$$F_{\text{cap}} = F_{\text{ret}} \cdot c_{\text{geom}} \cdot \text{clip}\!\left(1 - \left(\frac{\max(g,0)}{0.81}\right)^{10},\, 0,\, 1\right) + \mu_{\text{grip}} N, \qquad g \ge 0.72 \Rightarrow \text{Gate Clear}$$

## 3. 3D Ball Flight & 5-Body Wicket Collision
- **Flight (`src/aerodynamics/flight3d.ts`)**: Full 3D Cartesian integration with gravity, aerodynamic drag ($C_d$ adjusted by ball surface condition), Magnus lift ($\omega \times v_{\text{rel}}$), empirical seam swing ($C_{\text{seam}} \sin 2\alpha$), ambient wind (`windX`, `windY`), exponential spin decay, and oblique Coulomb bounce (`cor`, `mu`).
- **Wicket (`src/contact/wicket5Body.ts`)**: Three independent stumps (`off`, `middle`, `leg`, `0.711 m` height, `0.35 kg`) and two separate bails (`0.035 kg`). Zero forced hits: hitting one stump leaves non-contacted stumps completely undisturbed.

## 4. Independent Powered 3-DOF Python Verification (Defect 5 Resolved)
`python/verify_v20_full_3dof.py` implements the **complete powered 3-DOF mechanism** independently in Python (`NumPy` + `SciPy`) using RK4 integration, all 3 motor current loops, the official StepperOnline `34HS59-6004D-E1000` 60 V torque-speed curve (`9.0 N·m → 1.25 N·m`), Mitsubishi MELSERVO-J4 limits, contact dynamics, local `0.30 ms` PD feedback, and `4 ms` scalar predictive control.

- **Reduced 2-DOF SciPy `DOP853` (`rtol=1e-10`) energy drift:** `2.83 × 10⁻¹² %`
- **All 10 powered 3-DOF cases PASSED** (`Δv ≤ 0.056%`, `Δang ≤ 0.210°`), including `A_nom`, `B_nom`, `D_nom`, `E_nom`, `F_nom`, `F_ma_1_5`, `F_ma_2_79`, `F_shared_2ms`, `F_grip_wear`, and `F_thermal` (`python/v20_independent_verification.json`).

## 5. Independent C++17 Cross-Check (`cpp/v20_cpp_crosscheck.json`)
Compiled with `clang++ -O3 -std=c++17` (`150` paired draws, `dt = 0.0001 s`):

| Case | C++ Pass | TS V20 Pass | `Δv` (%) | `Δang` (°) | Status |
|---|---:|---:|---:|---:|---|
| Config D (Open Timing) | `18.67%` | `18.67%` | `0.062%` | `0.358°` | PASS |
| Config E (Local PD) | `100.00%` | `100.00%` | `0.067%` | `0.082°` | PASS |
| Config F (Scalar Predictive) | `100.00%` | `100.00%` | `0.067%` | `0.047°` | PASS |
| Config F + Shared Delay | `18.67%` | `20.00%` | `0.063%` | `0.310°` | PASS |

*Note:* Numerical agreement between solvers verifies mathematical implementation consistency; it does **not** constitute physical experimental validation.
