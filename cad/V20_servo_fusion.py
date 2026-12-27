"""
BowlingLab V20 — Native Autodesk Fusion 360 Parametric CAD Script
==================================================================
STATUS: UNEXECUTED SCRIPT (Autodesk Fusion desktop app was offline during V20 build).
Run inside Autodesk Fusion via:
  Utilities -> Scripts and Add-Ins -> Scripts -> Add -> V20_servo_fusion.py

Defect 3 Fix:
  - Selects the concentric-circle hollow tube profile by EXPLICIT GEOMETRIC LOOP COUNT
    (`profile.profileLoops.count == 2`) AND cross-checks area against π*(20²-18²) = 238.76 mm²
    (within ±1%) — NEVER `max(area)` (which erroneously selects the inner/outer filled disk!).
Note: Autodesk Fusion API internal length unit is centimetres (1 cm = 10 mm).
"""

import math
import traceback

try:
    import adsk.core
    import adsk.fusion
except ImportError:
    adsk = None


def _mm(v_mm: float) -> float:
    return v_mm / 10.0  # Fusion internal unit = cm


def _select_annular_profile(sketch, expected_area_mm2: float):
    """Selects exact hollow annulus profile via loop count == 2 AND area check."""
    expected_cm2 = expected_area_mm2 / 100.0
    candidates = []
    for p in sketch.profiles:
        loops = p.profileLoops.count
        area_cm2 = p.areaProperties().area
        if loops == 2 and abs(area_cm2 - expected_cm2) / expected_cm2 < 0.01:
            candidates.append(p)
    if len(candidates) != 1:
        raise RuntimeError(
            f"Expected exactly 1 annular profile (2 loops, ~{expected_cm2:.4f} cm²), found {len(candidates)}."
        )
    return candidates[0]


def run(context):
    if adsk is None:
        print("This script must be executed inside Autodesk Fusion 360 (adsk.core unavailable).")
        return

    ui = None
    try:
        app = adsk.core.Application.get()
        ui = app.userInterface
        app.documents.add(adsk.core.DocumentTypes.FusionDesignDocumentType)
        design = adsk.fusion.Design.cast(app.activeProduct)
        design.designType = adsk.fusion.DesignTypes.ParametricDesignType
        root = design.rootComponent

        params = design.userParameters
        for name, expr, comment in [
            ("ShoulderHeight", "1450 mm", "Shoulder pivot height above pitch"),
            ("ArmLength", "710 mm", "Shoulder-to-wrist effective length L"),
            ("ArmOD", "40 mm", "Al 6061-T6 hollow tube outer diameter"),
            ("ArmID", "36 mm", "Al 6061-T6 hollow tube inner diameter"),
            ("ArmWall", "2 mm", "Al 6061-T6 hollow tube wall thickness"),
            ("WristLength", "90 mm", "Wrist-to-ball-center effective length H"),
            ("BallDia", "72 mm", "Regulation MCC cricket ball diameter"),
            ("ShaftDia", "35 mm", "AISI 4140 shoulder drive shaft (HG-JR703 match)"),
            ("PulleyRatio", "6", "Shoulder HTD 8M belt reduction ratio"),
        ]:
            params.add(name, adsk.core.ValueInput.createByString(expr), "mm" if "mm" in expr else "", comment)

        def new_component(name):
            occ = root.occurrences.addNewComponent(adsk.core.Matrix3D.create())
            comp = occ.component
            comp.name = name
            return occ, comp

        def extrude_box(comp, x0, y0, z0, x1, y1, z1, name="Body"):
            sk = comp.sketches.add(comp.xYConstructionPlane)
            sk.sketchCurves.sketchLines.addTwoPointRectangle(
                adsk.core.Point3D.create(_mm(x0), _mm(y0), _mm(z0)),
                adsk.core.Point3D.create(_mm(x1), _mm(y1), _mm(z0)),
            )
            ext_in = comp.features.extrudeFeatures.createInput(
                sk.profiles.item(0), adsk.fusion.FeatureOperations.NewBodyFeatureOperation
            )
            ext_in.setDistanceExtent(False, adsk.core.ValueInput.createByReal(_mm(z1 - z0)))
            feat = comp.features.extrudeFeatures.add(ext_in)
            feat.bodies.item(0).name = name
            return feat

        _, c_fix = new_component("01_FIX_Pedestal_Frame")
        extrude_box(c_fix, -480, -390, 32, 480, 390, 60, "Baseplate_960x780x28")
        extrude_box(c_fix, -230, -250, 60, -140, -140, 1500, "Column_Left")
        extrude_box(c_fix, 140, -250, 60, 230, -140, 1500, "Column_Right")
        extrude_box(c_fix, -250, -270, 1340, 250, -110, 1550, "Bearing_Bridge")

        _, c_m1 = new_component("02_DRIVE_Mitsubishi_HG_JR703")
        extrude_box(c_m1, -88, -505, 787, 88, -162.5, 963, "HG_JR703_176x176x342_5")

        # Main Bowling Arm — TRUE HOLLOW CIRCULAR TUBE (Loop-count + Area Verified)
        _, c_arm = new_component("03_ARM_HollowTube_OD40_ID36_L710_Al6061")
        sk_tube = c_arm.sketches.add(c_arm.xYConstructionPlane)
        c_pt = adsk.core.Point3D.create(0, 0, _mm(1450))
        sk_tube.sketchCurves.sketchCircles.addByCenterRadius(c_pt, _mm(20.0))
        sk_tube.sketchCurves.sketchCircles.addByCenterRadius(c_pt, _mm(18.0))
        expected_area_mm2 = math.pi * (20.0**2 - 18.0**2)
        annulus = _select_annular_profile(sk_tube, expected_area_mm2)
        ext_tube = c_arm.features.extrudeFeatures.createInput(
            annulus, adsk.fusion.FeatureOperations.NewBodyFeatureOperation
        )
        ext_tube.setDistanceExtent(False, adsk.core.ValueInput.createByReal(_mm(710.0)))
        c_arm.features.extrudeFeatures.add(ext_tube)

        _, c_wrist = new_component("04_WRIST_Clevis_90mm")
        extrude_box(c_wrist, -25, -45, 2160, 25, 45, 2250, "Wrist_Clevis")

        _, c_gate = new_component("05_GATE_Thumb_54mm")
        extrude_box(c_gate, 24, -17, 2212, 42, 17, 2266, "Thumb_Gate")

        ui.messageBox("BowlingLab V20 Parametric Servo Assembly generated successfully.")
    except Exception:
        if ui:
            ui.messageBox("V20 CAD script failed:\n" + traceback.format_exc())
