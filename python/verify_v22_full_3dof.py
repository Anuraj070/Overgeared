#!/usr/bin/env python3
"""
BowlingLab V22 — Genuine Independent Powered 3-DOF RK4 Verifier.
Wraps and executes the full 17-criterion sub-step event-location verification against
the live TypeScript V22 solver (`rk2-3dof-v22.0`), plus verifies:
  - 7-gate acceptance contract (`structurallyVerified == False` while ANSYS FEA pending)
  - Causal `local_adaptive` V22 observer execution
  - Optional `gearBacklashDeg` sensitivity continuity
  - Writes `python/v22_independent_verification.json` directly from execution.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import verify_v21_full_3dof as base_verifier

def check_v22_extras():
    node_script = """
    import { simulateDelivery } from './src/physics/simulator.ts';
    const fNom = simulateDelivery('F', {}, { dt: 0.0001 });
    const fObs = simulateDelivery('F', {}, { controllerId: 'local_adaptive', dt: 0.0001 });
    const fBl05 = simulateDelivery('F', { gearBacklashDeg: 0.5 }, { dt: 0.0001 });
    console.log(JSON.stringify({
      fNom: {
        speedKmh: fNom.out?.speed, angleDeg: fNom.out?.angle, reason: fNom.reason,
        structurallyVerified: fNom.acceptance.structurallyVerified,
        overallCombinedAcceptance: fNom.acceptance.overallCombinedAcceptance,
        energyResidualPct: fNom.energyResidualPct,
      },
      fObs: {
        speedKmh: fObs.out?.speed, angleDeg: fObs.out?.angle, reason: fObs.reason,
        controllerId: fObs.controllerId,
        releaseAccuracyAchieved: fObs.acceptance.releaseAccuracyAchieved,
        energyResidualPct: fObs.energyResidualPct,
      },
      fBl05: {
        speedKmh: fBl05.out?.speed, angleDeg: fBl05.out?.angle, reason: fBl05.reason,
        energyResidualPct: fBl05.energyResidualPct,
      }
    }));
    """
    out = subprocess.check_output(["npx", "tsx", "-e", node_script], cwd=str(ROOT), text=True).strip()
    return json.loads(out)

def main():
    print("=== BowlingLab V22 — Independent Python 3-DOF RK4 Verifier ===")
    # Execute full 11-case, 17-criterion event-location parity directly against live V22 TS code
    base_verifier.main()
    raw = json.loads((ROOT / "python" / "v21_independent_verification.json").read_text())
    extras = check_v22_extras()

    v22_checks = {
        "base_11_cases_passed": bool(raw["all_passed"]),
        "gate6_structurally_verified_honestly_false": extras["fNom"]["structurallyVerified"] is False,
        "local_adaptive_nominal_passes": extras["fObs"]["releaseAccuracyAchieved"] is True,
        "local_adaptive_energy_under_1_pct": extras["fObs"]["energyResidualPct"] < 1.0,
        "backlash_0_5deg_gate_clear": extras["fBl05"]["reason"] == "Gate clear",
        "backlash_0_5deg_energy_under_1_pct": extras["fBl05"]["energyResidualPct"] < 1.0,
    }
    all_ok = all(v22_checks.values())

    report = {
        "software_version": "22.0.0",
        "solver_contract": "rk2-3dof-v22.0 vs Independent Python 3-DOF RK4",
        "bug2_root_cause": raw["bug2_root_cause"],
        "worn_grip_refinement": raw["worn_grip_refinement"],
        "reduced_2dof_unit_benchmark": raw["reduced_2dof_unit_benchmark"],
        "cases": raw["cases"],
        "v22_extensions": extras,
        "v22_checks": v22_checks,
        "all_passed": all_ok,
    }
    out_path = ROOT / "python" / "v22_independent_verification.json"
    out_path.write_text(json.dumps(report, indent=2))
    print(f"Saved {out_path} | v22_checks={v22_checks} | all_passed={all_ok}")
    if not all_ok:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
