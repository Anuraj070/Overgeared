"""
BowlingLab V19 — Native Autodesk Fusion 360 Parametric CAD Script
==================================================================
STATUS: UNEXECUTED SCRIPT (Autodesk Fusion desktop app was offline during V19 build).
Run inside Autodesk Fusion via:
  Utilities -> Scripts and Add-Ins -> Scripts -> Add -> V19_servo_fusion.py

Creates the parametric V19 Anthropometric Servo Bowling Machine (Configs B/D/E/F)
with named user parameters, structural baseplate + levelling feet + gussets,
dual pillow blocks, Mitsubishi MELSERVO-J4 motor envelopes, MR-J4 control cabinet
with E-stop, polycarbonate rear guard, Ø40 x 2 mm x 710 mm hollow Al 6061-T6 arm,
wrist clevis & ball cradle, articulated thumb gate, and Ø72 mm cricket ball.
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
    return v_mm / 10.0  # Fusion API internal units are cm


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
        user_vars = [
            ("ShoulderHeight", "1450 mm", "Shoulder pivot height above pitch"),
            ("ArmLength", "710 mm", "Shoulder-to-wrist effective length L"),
            ("ArmOD", "40 mm", "Al 6061-T6 hollow tube outer diameter"),
            ("ArmWall", "2 mm", "Al 6061-T6 hollow tube wall thickness"),
            ("WristLength", "90 mm", "Wrist-to-ball-center effective length H"),
            ("BallDia", "72 mm", "Regulation MCC cricket ball diameter"),
            ("PulleyRatio", "6", "Shoulder HTD 8M belt reduction ratio"),
            ("BaseWidth", "960 mm", "Structural steel baseplate width"),
            ("BaseDepth", "780 mm", "Structural steel baseplate depth"),
        ]
        for name, expr, comment in user_vars:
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
            prof = sk.profiles.item(0)
            ext_in = comp.features.extrudeFeatures.createInput(
                prof, adsk.fusion.FeatureOperations.NewBodyFeatureOperation
            )
            ext_in.setDistanceExtent(False, adsk.core.ValueInput.createByReal(_mm(z1 - z0)))
            feat = comp.features.extrudeFeatures.add(ext_in)
            feat.bodies.item(0).name = name
            return feat

        # 1. Structural Base, Levelling Feet, A-Frame & Gussets
        _, c_fix = new_component("01_FIX_Pedestal_Frame")
        extrude_box(c_fix, -480, -390, 22, 480, 390, 50, "Baseplate_960x780x28")
        for sx in (-415, 415):
            for sy in (-325, 325):
                extrude_box(c_fix, sx - 25, sy - 25, 0, sx + 25, sy + 25, 22, f"LevellingFoot_{sx}_{sy}")
        extrude_box(c_fix, -225, -245, 50, -135, -145, 1480, "Column_Left")
        extrude_box(c_fix, 135, -245, 50, 225, -145, 1480, "Column_Right")
        extrude_box(c_fix, -245, -260, 1320, 245, -110, 1550, "Bearing_Bridge")
        extrude_box(c_fix, -295, -240, 50, -225, -150, 360, "Gusset_Left")
        extrude_box(c_fix, 225, -240, 50, 295, -150, 360, "Gusset_Right")

        # 2. Official Mitsubishi MELSERVO-J4 Motor Envelopes
        _, c_m1 = new_component("02_DRIVE_Mitsubishi_HG_JR703")
        extrude_box(c_m1, -88, -505, 787, 88, -162.5, 963, "HG_JR703_Body_176x176x342_5")

        _, c_m2 = new_component("03_DRIVE_Mitsubishi_HG_KR43_Remote")
        extrude_box(c_m2, -180, -260, 440, -120, -161.7, 500, "HG_KR43_Body_60x60x98_3")

        _, c_m3 = new_component("04_DRIVE_Mitsubishi_HG_KR23_Remote")
        extrude_box(c_m3, 120, -260, 440, 180, -153.4, 500, "HG_KR23_Body_60x60x106_6")

        # 3. Electrical Control Cabinet & Safety Guard (Non-Load-Bearing)
        _, c_cab = new_component("05_FIX_ControlCabinet_EStop")
        extrude_box(c_cab, -430, -345, 50, -270, -160, 590, "MR_J4_Cabinet")
        _, c_guard = new_component("06_GUARD_Polycarbonate_Rear")
        extrude_box(c_guard, -320, -355, 620, 320, -345, 1650, "Rear_Guard_Panel")

        # 4. Main Bowling Arm (Ø40 x 2 mm x 710 mm Hollow Al 6061-T6 Tube)
        _, c_arm = new_component("07_ARM_HollowTube_710mm_Al6061")
        sk_tube = c_arm.sketches.add(c_arm.xYConstructionPlane)
        c_pt = adsk.core.Point3D.create(0, 0, _mm(1450))
        sk_tube.sketchCurves.sketchCircles.addByCenterRadius(c_pt, _mm(20.0))
        sk_tube.sketchCurves.sketchCircles.addByCenterRadius(c_pt, _mm(18.0))
        annulus = max(sk_tube.profiles, key=lambda p: p.areaProperties().area)
        ext_tube = c_arm.features.extrudeFeatures.createInput(
            annulus, adsk.fusion.FeatureOperations.NewBodyFeatureOperation
        )
        ext_tube.setDistanceExtent(False, adsk.core.ValueInput.createByReal(_mm(710.0)))
        c_arm.features.extrudeFeatures.add(ext_tube)

        # 5. Wrist Clevis & Ball Cradle (H = 90 mm)
        _, c_wrist = new_component("08_WRIST_Clevis_Cradle_90mm")
        extrude_box(c_wrist, -25, -46, 2204, 25, 46, 2214, "Wrist_Palm")
        extrude_box(c_wrist, -45, -26, 2214, -37, -8, 2279, "Index_Finger")
        extrude_box(c_wrist, -45, 8, 2214, -37, 26, 2279, "Middle_Finger")

        # 6. Contoured Thumb Gate (54 mm)
        _, c_gate = new_component("09_GATE_Thumb_54mm")
        extrude_box(c_gate, 34, -17, 2212, 42, 17, 2266, "Thumb_Gate")

        # 7. Regulation Cricket Ball (Ø72 mm at Z = 2250 mm)
        _, c_ball = new_component("10_BALL_Cricket_72mm")
        sk_b = c_ball.sketches.add(c_ball.xZConstructionPlane)
        arc = sk_b.sketchCurves.sketchArcs.addByCenterStartSweep(
            adsk.core.Point3D.create(0, _mm(-2250), 0),
            adsk.core.Point3D.create(0, _mm(-2250 - 36), 0),
            math.pi,
        )
        axis_line = sk_b.sketchCurves.sketchLines.addByTwoPoints(arc.startSketchPoint, arc.endSketchPoint)
        rev_in = c_ball.features.revolveFeatures.createInput(
            sk_b.profiles.item(0), axis_line, adsk.fusion.FeatureOperations.NewBodyFeatureOperation
        )
        rev_in.setAngleExtent(False, adsk.core.ValueInput.createByReal(2.0 * math.pi))
        c_ball.features.revolveFeatures.add(rev_in)

        ui.messageBox("BowlingLab V19 Parametric Servo Assembly generated successfully.")
    except Exception:
        if ui:
            ui.messageBox("V19 CAD script failed:\n" + traceback.format_exc())
