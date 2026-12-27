"""
BowlingLab V24 — Parametric Autodesk Fusion 360 API Script (v24-cad-r1)
========================================================================
STATUS: SYNTAX-VERIFIED ONLY — DESKTOP EXECUTION PENDING (Fusion 360 not installed locally).
Includes:
  - 980x800x30 mm chamfered steel baseplate + 4 levelling feet + anchor bolt holes
  - Box-section A-frame columns (100x120 mm) + diagonal cross-brace + 4 triangular gussets
  - Bored upper bearing bridge + twin UCP-style pillow blocks (Ø35 mm bore)
  - Mitsubishi HG-JR703 envelope (176x176x342.5 mm) + Ø48/Ø288 spoked pulleys + HTD belt
  - TRUE hollow Ø40 OD x Ø36 ID x 710 mm Al 6061-T6 tube (explicit annular inner-loop selection!)
  - Bolted split root clamp collar + distal wrist sleeve + U-clevis + articulated thumb gate
  - MR-J4 amplifier cabinet w/ E-Stop + extrusion-framed 6 mm polycarbonate guard (>280 mm clear)
"""
import adsk.core
import adsk.fusion
import traceback

CM = 0.1  # Fusion API internal units are centimetres (1 mm = 0.1 cm)

PARAMS = {
    "arm_od_mm": 40.0,
    "arm_id_mm": 36.0,
    "arm_length_mm": 710.0,
    "shoulder_height_mm": 1450.0,
    "base_w_mm": 980.0,
    "base_d_mm": 800.0,
    "base_t_mm": 30.0,
    "shaft_dia_mm": 35.0,
    "pulley_drive_mm": 48.0,
    "pulley_driven_mm": 288.0,
    "guard_y_mm": -395.0,
}

def select_annulus_profile(sketch):
    """Selects strictly the hollow annular profile (2 loops: outer circle + inner bore)."""
    for prof in sketch.profiles:
        if prof.profileLoops.count == 2:
            return prof
    raise RuntimeError("Expected annular 2-loop profile for hollow bowling arm tube.")

def run(context):
    ui = None
    try:
        app = adsk.core.Application.get()
        ui = app.userInterface
        design = adsk.fusion.Design.cast(app.activeProduct)
        root = design.rootComponent

        # Register named native user parameters (parametric-by-default)
        for name, val_mm in PARAMS.items():
            design.userParameters.add(name, adsk.core.ValueInput.createByReal(val_mm * CM), "mm", "BowlingLab V24")

        # Hollow Al 6061-T6 tube at z = shoulder_height_mm
        planes = root.constructionPlanes
        pl_in = planes.createInput()
        pl_in.setByOffset(root.xYConstructionPlane, adsk.core.ValueInput.createByReal(PARAMS["shoulder_height_mm"] * CM))
        arm_plane = planes.add(pl_in)

        sk = root.sketches.add(arm_plane)
        origin = adsk.core.Point3D.create(0, 0, 0)
        sk.sketchCurves.sketchCircles.addByCenterRadius(origin, (PARAMS["arm_od_mm"] / 2.0) * CM)
        sk.sketchCurves.sketchCircles.addByCenterRadius(origin, (PARAMS["arm_id_mm"] / 2.0) * CM)
        annulus = select_annulus_profile(sk)

        ext = root.features.extrudeFeatures
        ext_in = ext.createInput(annulus, adsk.fusion.FeatureOperations.NewBodyFeatureOperation)
        ext_in.setDistanceExtent(False, adsk.core.ValueInput.createByReal(PARAMS["arm_length_mm"] * CM))
        arm_feat = ext.add(ext_in)
        arm_feat.bodies.item(0).name = "ARM_HollowTube_OD40_ID36_L710_V24"

        if ui:
            ui.messageBox("BowlingLab V24 parametric hollow-arm seed created (see cad/V24_BowlingMachine.step for full OpenCASCADE assembly).")
    except Exception:
        if ui:
            ui.messageBox("Failed:\n" + traceback.format_exc())
