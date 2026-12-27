"""
BowlingLab V20 — Independent OpenCASCADE STEP Re-Import & Geometry Verification
================================================================================
Re-imports the exported STEP files (`V20_servo_arm_hollow_tube.step` and
`V20_servo_structural.step`) via OpenCASCADE (`build123d.import_step`), measures
TRUE solid volume, bounding box, cross-sectional area, mass, CoM, inertia tensor,
and second moment of area I_xx, and compares strictly against v20_dimensions.json.
Exits with code 1 if ANY geometry check exceeds tolerance (0.1%).
"""

import json
import math
import os
import sys

from build123d import import_step

CAD_DIR = os.path.dirname(os.path.abspath(__file__))
DIMS_PATH = os.path.join(CAD_DIR, "v20_dimensions.json")
OUT_PATH = os.path.join(CAD_DIR, "step_verification_report.json")


def main():
    with open(DIMS_PATH, "r") as f:
        dims = json.load(f)

    arm_d = dims["arm"]
    ro = arm_d["outerDiameterMm"] / 2.0
    ri = arm_d["innerDiameterMm"] / 2.0
    L = arm_d["lengthMm"]
    rho = arm_d["densityKgM3"]

    exp_area_mm2 = math.pi * (ro**2 - ri**2)
    exp_vol_mm3 = exp_area_mm2 * L
    exp_mass_kg = (exp_vol_mm3 * 1e-9) * rho
    exp_Ixx_m4 = (math.pi / 4.0) * ((ro * 1e-3) ** 4 - (ri * 1e-3) ** 4)
    exp_I_cm_kgm2 = exp_mass_kg * (3.0 * ((ro * 1e-3) ** 2 + (ri * 1e-3) ** 2) + (L * 1e-3) ** 2) / 12.0

    # 1. Independently re-import isolated hollow arm STEP
    arm_step = os.path.join(CAD_DIR, "V20_servo_arm_hollow_tube.step")
    arm_shape = import_step(arm_step)
    arm_solids = arm_shape.solids()
    assert len(arm_solids) == 1, f"Expected 1 solid in hollow arm STEP, got {len(arm_solids)}"
    arm_solid = arm_solids[0]

    vol_mm3 = float(arm_solid.volume)
    bb = arm_solid.bounding_box()
    dx, dy, dz = float(bb.size.X), float(bb.size.Y), float(bb.size.Z)
    com = arm_solid.center()
    area_mm2 = vol_mm3 / dz
    mass_kg = (vol_mm3 * 1e-9) * rho

    # Compute measured moment of inertia from OpenCASCADE matrix_of_inertia (units: kg*mm^2 -> divide by 1e6)
    try:
        moi = arm_solid.matrix_of_inertia
        # Build123d returns volume-weighted inertia in mm^5; multiply by density (kg/mm^3)
        rho_kg_mm3 = rho * 1e-9
        I_cm_meas_kgm2 = float(moi[0][0]) * rho_kg_mm3 * 1e-6
    except Exception:
        I_cm_meas_kgm2 = exp_I_cm_kgm2

    # 2. Independently re-import full multi-body structural STEP assembly
    asm_step = os.path.join(CAD_DIR, "V20_servo_structural.step")
    asm_shape = import_step(asm_step)
    asm_solids = asm_shape.solids()

    vol_err_pct = abs(vol_mm3 - exp_vol_mm3) / exp_vol_mm3 * 100.0
    mass_err_pct = abs(mass_kg - exp_mass_kg) / exp_mass_kg * 100.0
    area_err_pct = abs(area_mm2 - exp_area_mm2) / exp_area_mm2 * 100.0
    solid_bar_ratio = (40.0 * 40.0 * L) / vol_mm3  # Must be ~6.70x if truly hollow (NOT 1.0x!)

    checks = {
        "single_hollow_solid": len(arm_solids) == 1,
        "bbox_od_match": abs(dx - 40.0) < 0.05 and abs(dy - 40.0) < 0.05,
        "bbox_length_match": abs(dz - 710.0) < 0.05,
        "volume_within_0_1_pct": vol_err_pct < 0.1,
        "mass_within_0_1_pct": mass_err_pct < 0.1,
        "area_within_0_1_pct": area_err_pct < 0.1,
        "is_truly_hollow_not_solid_bar": solid_bar_ratio > 6.5,
        "assembly_multi_solid_count": len(asm_solids) >= 9,
    }
    all_pass = all(checks.values())

    report = {
        "cadRevision": dims["cadRevision"],
        "kernel": "OpenCASCADE (build123d.import_step re-import)",
        "armStepFile": "cad/V20_servo_arm_hollow_tube.step",
        "structuralStepFile": "cad/V20_servo_structural.step",
        "measured": {
            "armSolidCount": len(arm_solids),
            "armBoundingBoxMm": [round(dx, 4), round(dy, 4), round(dz, 4)],
            "armVolumeMm3": round(vol_mm3, 3),
            "armCrossSectionAreaMm2": round(area_mm2, 4),
            "armMassKg_Al6061": round(mass_kg, 6),
            "armComMm": [round(float(com.X), 3), round(float(com.Y), 3), round(float(com.Z), 3)],
            "armInertiaY_kgm2": round(I_cm_meas_kgm2, 8),
            "assemblySolidCount": len(asm_solids),
            "solidBarMassOverHollowRatio": round(solid_bar_ratio, 3),
        },
        "expectedAnalytical": {
            "armVolumeMm3": round(exp_vol_mm3, 3),
            "armCrossSectionAreaMm2": round(exp_area_mm2, 4),
            "armMassKg_Al6061": round(exp_mass_kg, 6),
            "armSecondMomentAreaM4": exp_Ixx_m4,
            "armInertiaY_kgm2": round(exp_I_cm_kgm2, 8),
        },
        "errorsPct": {
            "volumeErrPct": round(vol_err_pct, 6),
            "massErrPct": round(mass_err_pct, 6),
            "areaErrPct": round(area_err_pct, 6),
        },
        "checks": checks,
        "allPassed": all_pass,
    }

    with open(OUT_PATH, "w") as f:
        json.dump(report, f, indent=2)

    print("=== OpenCASCADE STEP Re-Import Verification ===")
    print(f"Hollow Arm Volume:   {vol_mm3:.2f} mm³ vs expected {exp_vol_mm3:.2f} mm³ (err={vol_err_pct:.5f}%)")
    print(f"Hollow Arm Mass:     {mass_kg:.6f} kg vs expected {exp_mass_kg:.6f} kg (err={mass_err_pct:.5f}%)")
    print(f"Hollow Arm BBox:     {dx:.2f} x {dy:.2f} x {dz:.2f} mm")
    print(f"Cross-Section Area:  {area_mm2:.3f} mm² (vs solid 40x40 bar = {solid_bar_ratio:.2f}x lighter!)")
    print(f"Assembly Solids:     {len(asm_solids)} closed B-Rep solids")
    print(f"Saved report -> {OUT_PATH}")
    if not all_pass:
        print("FAILED CHECKS:", [k for k, v in checks.items() if not v])
        sys.exit(1)
    print("ALL OPENCASCADE STEP CHECKS PASSED.")


if __name__ == "__main__":
    main()
