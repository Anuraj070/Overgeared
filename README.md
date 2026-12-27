# Overgeared — BowlingLab V26 (Mechanism & Stadium Studio)

Interactive 3-DOF anthropometric cricket bowling machine simulation, native **Autodesk Fusion 360** parametric B-Rep CAD inspection workbench, coupled multibody forward-dynamics solver, and Monte Carlo robustness platform.

**Live Demo (Vercel):** https://overgeared-ebon.vercel.app  
**Research Reference:** Bickramdass, Persad & Loutan Jr., *HighTech and Innovation Journal* (2021), [DOI: 10.28991/HIJ-2021-02-02-04](https://hightechjournal.org/index.php/HIJ/article/view/76) *(Configuration C remains strictly a published literature speed reference, never misrepresented as a solved result).*

---

## Highlights

- **Native Autodesk Fusion 360 Parametric CAD (Configs B–F):** Built natively in Autodesk Fusion 360 (`205` B-Rep solids across 7 sub-components, `20` named user parameters, `723` timeline features with `0` errors, and `3` As-Built Revolute Joints `JOINT_Shoulder`, `JOINT_Wrist`, `JOINT_ThumbGate`), exported directly to [V26_BowlingMachine_Fusion360.f3d](cad/V26_BowlingMachine_Fusion360.f3d), [V26_BowlingMachine.step](cad/V26_BowlingMachine.step), [V26_arm_hollow_tube.step](cad/V26_arm_hollow_tube.step), and [v26_servo.glb](public/models/v26_servo.glb).
- **Exact CAD-to-Physics Parity:** Hollow Al 6061-T6 bowling arm (`OD 40 mm × ID 36 mm × L 710 mm`) verified by both Fusion 360 and OpenCASCADE STEP re-import at `169,520.34 mm³` / `0.457705 kg` (`0.0000%` error).
- **Straddle-Mounted Drivetrain & Zero-Clipping Wrist Cradle:** Twin UCP-207 pillow blocks with visible chrome bearing balls straddle-mounting the 60T spoked driven pulley (`Ø288 mm`), 72-tooth animated HTD-8M belt (`y = -195 mm`), bronze tensioner idler, 18T drive pulley, finned HG-JR703 servo, and smooth analytical Fusion curved orange cradle/thumb jaws with concave TPU pads and twin helical torsion springs.
- **6 Machine Configurations (A–F):** Side-by-side comparison across benchtop stepper (`A`), optimised servo (`B`), published spring reference (`C`), predictive baseline (`D`), local encoder feedback (`E`), and scalar predictive control (`F`).
- **Dual Mechanism + Full 20.12 m Cricket Stadium Workbench:** Draggable `65% / 35%` split view, `7` playback speeds (`0.01×–1×`), `9` mechanism inspection cameras, `10-step` guided sequence, `Explode`/`Section`/`X-ray` controls, and clear `A/B/C` classification (solved 3-DOF dynamics vs derived kinematic drivetrain vs illustrative visual cues).
- **Automated Verification:** `157 / 157` Vitest regression & physics tests passing.

---

## Quick Start

```bash
npm install
npm test            # Run all 157 Vitest unit, physics, CAD & boundary regression tests
npm run build       # TypeScript type-check + Vite production build
npm run dev         # Local dev server
npm run preview     # Production preview at http://127.0.0.1:4260/
```

## Key Engineering Documentation

- [V26 Implementation Report](docs/V26_IMPLEMENTATION_REPORT.md)
- [V26 Validation Report](docs/V26_VALIDATION_REPORT.md)
- [V25 vs V26 Comparison](docs/V25_VS_V26_COMPARISON.md)
- [V26 Known Limitations & Pending Validation](docs/V26_KNOWN_LIMITATIONS.md) *(ANSYS FEA and physical hardware validation are honestly marked PENDING)*
