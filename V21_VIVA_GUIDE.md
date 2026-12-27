# BowlingLab V21 — Viva & Technical Presentation Guide

1. **What problem does BowlingLab V21 solve?**  
   Replacing HIJ 2021's spring-powered bowling arm (80 mph published reference, Config C) with a servo-driven, 3-DOF coupled anthropometric arm targeting `125 km/h ± 3%` and `−3.0° ± 1.0°` with `>95%` Wilson lower-bound reliability.
2. **Why did V20's worn-grip verification disagree between Python and TypeScript?**  
   At `t = 92.75 ms`, the worn TPU grip (`210 N`, `μ = 0.42`) genuinely slips (`Pocket slip`) `0.05 ms` before the gate clears `0.72 rad`. V20 stepped past it without sub-step root finding. V21 added linear sub-step event-location comparison (`alphaClear < alphaFail`) in BOTH solvers — all **11 / 11** cases now match on speed, angle, timing, AND release mechanism across `0.20 → 0.025 ms`.
3. **Why does Config F NOT clearly beat Config E?**  
   In our 12-scenario paired CRN study (`n=200`, `seed=21001`), fast local PD (**E**) already reaches `100.0%` under nominal ±2 ms jitter and even beats F at ±4 ms (`100.0%` vs `97.0%`). F only beat E under `+1.0 ms` extra sensor lag (`4.0%` vs `0.0%`). **Honesty over hype:** local feedback itself is the breakthrough; the scalar predictive term provides marginal value only in a narrow lag band.
4. **How do you prevent stale ANSYS or Monte Carlo reports?**  
   Every snapshot stores a pure FIPS 180-4 SHA-256 of the actual normalized 21-column CSV load history (`loadHistorySha256`), a composite `structuralAnalysisSha256` bound to the OpenCASCADE STEP SHA-256, and an immutable `inputFingerprint`. Mismatches are rejected automatically.
5. **What is still pending externally?**  
   Physical rig construction, ANSYS Mechanical FEA execution (handoff CSV + STEP ready), native Fusion 360 script execution (`cad/V21_servo_fusion.py`), and experimental wind-tunnel/high-speed camera calibration of aerodynamic seam swing.
