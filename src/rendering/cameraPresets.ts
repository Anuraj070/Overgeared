// BowlingLab V20 — 17 Camera Presets & 14-Phase Automatic Cinematic Delivery Sequence
import type { CameraPresetId } from '../types/domain';

export interface CameraPresetDef {
  id: CameraPresetId;
  label: string;
  shortLabel: string;
  category: 'stadium' | 'machine' | 'mechanism' | 'pitch' | 'cad';
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  followBall?: boolean;
  dynamicFocusGroup?: 'MACHINE' | 'DRIVE' | 'MOTOR' | 'BEARINGS' | 'WRIST' | 'GATE' | 'BALL';
  exploded?: boolean;
  section?: boolean;
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetDef> = {
  stadium_aerial: {
    id: 'stadium_aerial',
    label: '01 · Stadium Aerial Overview',
    shortLabel: 'Aerial',
    category: 'stadium',
    pos: [-22, 26, 48],
    target: [12, 1.5, 0],
    fov: 46,
  },
  broadcast_bowling: {
    id: 'broadcast_bowling',
    label: '02 · Hero Broadcast Bowling View',
    shortLabel: 'Broadcast',
    category: 'stadium',
    pos: [-4.45, 2.28, 5.05],
    target: [5.0, 1.04, 0.0],
    fov: 43,
  },
  isometric_overview: {
    id: 'isometric_overview',
    label: '03 · Isometric Machine Overview',
    shortLabel: 'Isometric',
    category: 'machine',
    pos: [3.25, 2.48, 3.65],
    target: [0.0, 1.22, 0.0],
    fov: 40,
  },
  full_machine: {
    id: 'full_machine',
    label: '04 · Complete Machine Elevation',
    shortLabel: 'Full Machine',
    category: 'machine',
    pos: [0.65, 1.48, 3.65],
    target: [0.0, 1.12, 0.0],
    fov: 38,
    dynamicFocusGroup: 'MACHINE',
  },
  shoulder_drivetrain: {
    id: 'shoulder_drivetrain',
    label: '05 · Shoulder Drivetrain & Belt',
    shortLabel: 'Drivetrain',
    category: 'mechanism',
    pos: [0.42, 1.38, 1.55],
    target: [0.0, 1.18, 0.12],
    fov: 36,
    dynamicFocusGroup: 'DRIVE',
  },
  wrist_mechanism: {
    id: 'wrist_mechanism',
    label: '06 · Wrist Mechanism',
    shortLabel: 'Wrist',
    category: 'mechanism',
    pos: [0.35, 2.08, 0.72],
    target: [0.0, 1.88, 0.0],
    fov: 32,
    dynamicFocusGroup: 'WRIST',
  },
  thumb_grip_closeup: {
    id: 'thumb_grip_closeup',
    label: '07 · Thumb & Grip Close-Up',
    shortLabel: 'Grip',
    category: 'mechanism',
    pos: [0.22, 1.98, 0.36],
    target: [0.0, 1.92, 0.0],
    fov: 28,
    dynamicFocusGroup: 'GATE',
  },
  ball_separation: {
    id: 'ball_separation',
    label: '08 · Ball Separation Close-Up',
    shortLabel: 'Separation',
    category: 'mechanism',
    pos: [0.85, 2.25, 1.05],
    target: [0.15, 2.1, 0.0],
    fov: 35,
    dynamicFocusGroup: 'BALL',
  },
  ball_follow: {
    id: 'ball_follow',
    label: '09 · Ball-Follow Camera',
    shortLabel: 'Follow',
    category: 'pitch',
    pos: [3.2, 2.4, 3.8],
    target: [1.2, 1.5, 0.0],
    fov: 42,
    followBall: true,
  },
  full_pitch: {
    id: 'full_pitch',
    label: '10 · Full Cricket Pitch (20.12 m)',
    shortLabel: 'Full Pitch',
    category: 'pitch',
    pos: [9.5, 9.2, 24.5],
    target: [9.5, 0.9, 0.0],
    fov: 48,
  },
  batter_perspective: {
    id: 'batter_perspective',
    label: '11 · Batter Perspective',
    shortLabel: 'Batter',
    category: 'pitch',
    pos: [21.3, 1.58, 0.18],
    target: [1.0, 1.35, 0.0],
    fov: 42,
  },
  bowler_perspective: {
    id: 'bowler_perspective',
    label: '12 · Bowler Perspective',
    shortLabel: 'Bowler',
    category: 'pitch',
    pos: [-3.4, 2.35, 0.35],
    target: [14.0, 1.0, 0.0],
    fov: 42,
  },
  side_elevation: {
    id: 'side_elevation',
    label: '13 · Side Elevation',
    shortLabel: 'Side',
    category: 'machine',
    pos: [0.15, 1.38, 4.45],
    target: [0.15, 1.22, 0.0],
    fov: 38,
  },
  top_plan: {
    id: 'top_plan',
    label: '14 · Top Plan View',
    shortLabel: 'Top Plan',
    category: 'pitch',
    pos: [9.2, 22.0, 0.05],
    target: [9.2, 0.0, 0.0],
    fov: 48,
  },
  wicket_impact: {
    id: 'wicket_impact',
    label: '15 · Wicket Impact',
    shortLabel: 'Wicket',
    category: 'pitch',
    pos: [17.0, 1.15, 2.3],
    target: [19.146, 0.42, 0.0],
    fov: 36,
  },
  exploded_assembly: {
    id: 'exploded_assembly',
    label: '16 · Exploded CAD Assembly',
    shortLabel: 'Exploded',
    category: 'cad',
    pos: [3.0, 2.3, 3.25],
    target: [0.0, 1.25, 0.08],
    fov: 40,
    exploded: true,
  },
  cross_section: {
    id: 'cross_section',
    label: '17 · Cross-Section Inspection',
    shortLabel: 'Section',
    category: 'cad',
    pos: [2.35, 1.55, 4.35],
    target: [0.0, 1.12, 0.0],
    fov: 40,
    section: true,
  },
};

export const CAMERA_PRESET_LIST: CameraPresetDef[] = Object.values(CAMERA_PRESETS);

// 14-Phase Broadcast Cinematic Sequence driven by real simulation event timestamps
export const CINEMATIC_PHASES: {
  id: number;
  title: string;
  subtitle: string;
  camera: CameraPresetId;
  playbackRate: number;
}[] = [
  { id: 1, title: 'Stadium Establishing Shot', subtitle: '360° oval cricket arena & 20.12 m turf square', camera: 'stadium_aerial', playbackRate: 0.4 },
  { id: 2, title: 'Approaching the Machine', subtitle: 'Legal bowling crease alignment', camera: 'broadcast_bowling', playbackRate: 0.35 },
  { id: 3, title: 'Mechanical Assembly Overview', subtitle: 'Industrial gusseted pedestal & hollow Al 6061 arm', camera: 'isometric_overview', playbackRate: 0.3 },
  { id: 4, title: 'Ball Retention Mechanism', subtitle: 'Live framing on articulated TPU thumb gate', camera: 'thumb_grip_closeup', playbackRate: 0.16 },
  { id: 5, title: 'Motor Acceleration', subtitle: 'HG-JR703 torque ramp through 6:1 HTD belt', camera: 'shoulder_drivetrain', playbackRate: 0.18 },
  { id: 6, title: 'Shoulder Arm Swing', subtitle: 'Coupled 3-DOF forward dynamics sweep', camera: 'full_machine', playbackRate: 0.18 },
  { id: 7, title: 'Wrist Clevis Flick', subtitle: 'Terminal speed & seam spin imparting', camera: 'wrist_mechanism', playbackRate: 0.12 },
  { id: 8, title: 'Thumb Gate Opening', subtitle: 'Controlled release clearance window', camera: 'thumb_grip_closeup', playbackRate: 0.07 },
  { id: 9, title: 'Ultra-Slow-Motion Separation', subtitle: 'Zero-contact physical detachment', camera: 'ball_separation', playbackRate: 0.045 },
  { id: 10, title: '3D Ball Flight Tracking', subtitle: 'Drag, Magnus, seam & ambient wind', camera: 'ball_follow', playbackRate: 0.35 },
  { id: 11, title: 'Pitch Bounce', subtitle: 'Viscoelastic restitution & Coulomb slip-spin', camera: 'full_pitch', playbackRate: 0.25 },
  { id: 12, title: 'Wicket Interaction', subtitle: 'Independent 5-body stump & bail impact', camera: 'wicket_impact', playbackRate: 0.12 },
  { id: 13, title: 'Follow-Through & Braking', subtitle: 'Regenerative shoulder deceleration', camera: 'side_elevation', playbackRate: 0.25 },
  { id: 14, title: 'Delivery Summary', subtitle: 'Full trajectory & broadcast telemetry', camera: 'broadcast_bowling', playbackRate: 0.5 },
];
