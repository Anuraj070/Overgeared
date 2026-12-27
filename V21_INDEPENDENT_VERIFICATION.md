# BowlingLab V21 — Independent Three-Solver Verification

1. **TypeScript RK2 (`src/dynamics/forwardDynamics.ts`) vs Python RK4 (`python/verify_v21_full_3dof.py`):**
   - **`all_passed = True`** across **11** powered 3-DOF cases (17 strict criteria incl. release mechanism, gate clear, pocket slip, grip overload, retained state).
   - Worn grip root cause resolved via sub-step linear event-location root comparison (`alphaClear < alphaFail`); matches **`Pocket slip`** at `0.20, 0.10, 0.05, 0.025 ms`.
   - SciPy DOP853 2-DOF unit benchmark energy drift: `2.834e-12%`.
2. **C++17 (`cpp/bench.cpp`) vs TypeScript (`cpp/v21_cpp_crosscheck.json`, `n=150`, `dt=0.10 ms`):**
   - Config D (Open Timing): C++ `18.67%` (`125.078 km/h`) vs TS `18.67%` (`125.155 km/h`), `Δv=0.0619%`, `Δang=0.3582°` — **PASS**
   - Config E (Local PD): C++ `100%` (`125.145 km/h`) vs TS `100%` (`125.228 km/h`), `Δv=0.0666%`, `Δang=0.082°` — **PASS**
   - Config F (Scalar Predictive): C++ `100%` (`125.16 km/h`) vs TS `100%` (`125.244 km/h`), `Δv=0.0669%`, `Δang=0.0469°` — **PASS**
   - Config F + Shared Timing Delay: C++ `18.67%` (`125.102 km/h`) vs TS `20%` (`125.181 km/h`), `Δv=0.063%`, `Δang=0.31°` — **PASS**
