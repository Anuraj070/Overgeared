// BowlingLab V21 — Authoritative Single-Owner Camera State Machine
// Fixes V20 Bug / Visual Defect:
//   - Single source of truth for preset transitions, live component framing, ball follow, manual orbit,
//     transition cancellation, and immediate reframing on rewind / config switch / replay / workspace switch.
//   - Strictly excludes diagnostic markers & transparent safety guards from framing Box3 calculations.

import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CameraPresetId } from '../types/domain';
import { CAMERA_PRESETS } from './cameraPresets';

export type CameraMode = 'preset' | 'manual' | 'focus_group' | 'ball_follow' | 'locked';

export interface CameraSnapshot {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  preset: CameraPresetId;
}

export class CameraController {
  public mode: CameraMode = 'preset';
  public activePreset: CameraPresetId = 'broadcast_bowling';
  public locked = false;

  private posGoal = new THREE.Vector3(-2.6, 1.98, 2.55);
  private targetGoal = new THREE.Vector3(6.8, 1.02, -0.05);
  private fovGoal = 42;
  private transitioning = false;
  private transitionSeq = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly controls: OrbitControls
  ) {
    this.controls.addEventListener('start', () => {
      // User manual orbit immediately cancels active preset transition (never fights the user!)
      if (!this.locked && this.transitioning) {
        this.cancelTransition();
      }
      if (!this.locked && (this.mode === 'preset' || this.mode === 'focus_group')) {
        this.mode = 'manual';
      }
    });
  }

  public cancelTransition(): void {
    this.transitionSeq++;
    this.transitioning = false;
  }

  public setLocked(locked: boolean): void {
    this.locked = locked;
    this.controls.enabled = !locked;
    if (locked) this.cancelTransition();
  }

  public applyPreset(
    id: CameraPresetId,
    instant = false,
    dynamicTargetBox?: THREE.Box3 | null
  ): void {
    const def = CAMERA_PRESETS[id];
    if (!def) return;
    this.cancelTransition();
    this.activePreset = id;

    if (def.followBall) {
      this.mode = 'ball_follow';
    } else if (def.dynamicFocusGroup) {
      this.mode = 'focus_group';
    } else {
      this.mode = 'preset';
    }

    this.fovGoal = def.fov;

    if (def.dynamicFocusGroup && dynamicTargetBox && !dynamicTargetBox.isEmpty()) {
      const center = dynamicTargetBox.getCenter(new THREE.Vector3());
      const size = dynamicTargetBox.getSize(new THREE.Vector3());
      const fovRad = THREE.MathUtils.degToRad(def.fov);
      const aspect = Math.max(this.camera.aspect, 0.45);
      const hFov = 2 * Math.atan(Math.tan(fovRad * 0.5) * aspect);

      // Clear unobstructed viewing direction for each mechanism group.
      // Note: machineRoot.rotation.x = -PI/2 maps CAD +Y (open front: arm, belt face,
      // spoked pulleys, meshed spur gears, E-stop door) -> Three.js -Z!
      const dir =
        def.dynamicFocusGroup === 'DRIVE'
          ? new THREE.Vector3(0.32, 0.14, -0.94).normalize()
          : def.dynamicFocusGroup === 'MOTOR'
            ? new THREE.Vector3(0.68, 0.22, -0.70).normalize()
            : def.dynamicFocusGroup === 'BEARINGS'
              ? new THREE.Vector3(0.55, 0.26, -0.79).normalize()
              : def.dynamicFocusGroup === 'WRIST'
                ? new THREE.Vector3(0.48, 0.22, 0.85).normalize()
                : def.dynamicFocusGroup === 'BALL'
                  ? new THREE.Vector3(0.64, 0.24, 0.73).normalize()
                  : def.dynamicFocusGroup === 'MACHINE'
                    ? new THREE.Vector3(0.28, 0.14, -0.95).normalize()
                    : new THREE.Vector3(0.44, 0.20, 0.88).normalize();

      // Exact camera-basis projected box fitting (guarantees full assembly/part visibility without clipping!)
      const worldUp = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
      if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
      const up = new THREE.Vector3().crossVectors(dir, right).normalize();

      const halfW =
        0.5 * (Math.abs(right.x) * size.x + Math.abs(right.y) * size.y + Math.abs(right.z) * size.z);
      const halfH =
        0.5 * (Math.abs(up.x) * size.x + Math.abs(up.y) * size.y + Math.abs(up.z) * size.z);
      const halfD =
        0.5 * (Math.abs(dir.x) * size.x + Math.abs(dir.y) * size.y + Math.abs(dir.z) * size.z);

      const pad = def.dynamicFocusGroup === 'MACHINE' ? 1.18 : def.dynamicFocusGroup === 'GATE' ? 1.35 : 1.24;
      const distV = (halfH * pad) / Math.tan(fovRad * 0.5);
      const distH = (halfW * pad) / Math.tan(hFov * 0.5);
      const minDist = def.dynamicFocusGroup === 'GATE' ? 0.30 : def.dynamicFocusGroup === 'WRIST' ? 0.44 : 0.65;
      const dist = Math.max(distV, distH, minDist) + halfD * 0.85;

      this.targetGoal.copy(center);
      this.posGoal.copy(center).addScaledVector(dir, dist);
    } else if (id === 'full_pitch') {
      // Aspect-aware pitch Box3 fit so bowling machine (x=0) AND batter stumps (x=19.15) stay uncropped at ANY pane width!
      const pitchBox = new THREE.Box3(
        new THREE.Vector3(-1.4, 0.0, -2.0),
        new THREE.Vector3(20.6, 2.35, 2.0)
      );
      const center = pitchBox.getCenter(new THREE.Vector3());
      const size = pitchBox.getSize(new THREE.Vector3());
      const aspect = Math.max(this.camera.aspect, 0.45);
      const fov = aspect < 1.05 ? 50 : 45;
      this.fovGoal = fov;
      const fovRad = THREE.MathUtils.degToRad(fov);
      const hFov = 2 * Math.atan(Math.tan(fovRad * 0.5) * aspect);
      const dir = aspect < 1.15
        ? new THREE.Vector3(-0.62, 0.36, 0.69).normalize()
        : new THREE.Vector3(-0.18, 0.31, 0.93).normalize();
      const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
      const up = new THREE.Vector3().crossVectors(dir, right).normalize();
      const halfW = 0.5 * (Math.abs(right.x) * size.x + Math.abs(right.y) * size.y + Math.abs(right.z) * size.z);
      const halfH = 0.5 * (Math.abs(up.x) * size.x + Math.abs(up.y) * size.y + Math.abs(up.z) * size.z);
      const halfD = 0.5 * (Math.abs(dir.x) * size.x + Math.abs(dir.y) * size.y + Math.abs(dir.z) * size.z);
      const dist = Math.max((halfH * 1.32) / Math.tan(fovRad * 0.5), (halfW * 1.10) / Math.tan(hFov * 0.5)) + halfD * 0.6;
      this.targetGoal.copy(center);
      this.posGoal.copy(center).addScaledVector(dir, dist);
    } else {
      this.posGoal.set(...def.pos);
      this.targetGoal.set(...def.target);
    }

    if (instant) {
      this.camera.position.copy(this.posGoal);
      this.controls.target.copy(this.targetGoal);
      this.camera.fov = this.fovGoal;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.transitioning = false;
    } else {
      this.transitioning = true;
    }
  }

  public focusBoundingBox(box: THREE.Box3, instant = false, dirVec?: THREE.Vector3): void {
    if (box.isEmpty()) return;
    this.cancelTransition();
    this.mode = 'focus_group';
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 0.14);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = Math.max((radius * 2.2) / Math.tan(fovRad * 0.5), 0.55);
    const dir = (dirVec ?? new THREE.Vector3(0.58, 0.32, 0.74)).clone().normalize();

    this.targetGoal.copy(center);
    this.posGoal.copy(center).addScaledVector(dir, dist);
    this.fovGoal = 36;
    if (instant) {
      this.camera.position.copy(this.posGoal);
      this.controls.target.copy(this.targetGoal);
      this.controls.update();
      this.transitioning = false;
    } else {
      this.transitioning = true;
    }
  }

  public trackGroupInstant(box: THREE.Box3, snapIfJump = true): void {
    if (this.locked || this.mode !== 'focus_group' || box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const delta = center.clone().sub(this.controls.target);
    if (!snapIfJump && delta.length() < 1e-4) return;
    this.controls.target.copy(center);
    this.camera.position.add(delta);
    this.targetGoal.copy(center);
    this.posGoal.add(delta);
    this.controls.update();
  }

  public trackBall(ballPos: THREE.Vector3): void {
    if (this.locked || this.activePreset !== 'ball_follow') return;
    this.mode = 'ball_follow';
    const desiredPos = ballPos.clone().add(new THREE.Vector3(-2.5, 1.05, 2.35));
    this.controls.target.lerp(ballPos, 0.18);
    this.camera.position.lerp(desiredPos, 0.13);
    this.targetGoal.copy(this.controls.target);
    this.posGoal.copy(this.camera.position);
    this.controls.update();
  }

  public update(dt: number): void {
    if (!this.transitioning || this.locked) return;
    const alpha = 1 - Math.exp(-16.0 * Math.min(dt, 0.05));
    this.camera.position.lerp(this.posGoal, alpha);
    this.controls.target.lerp(this.targetGoal, alpha);
    if (Math.abs(this.camera.fov - this.fovGoal) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, this.fovGoal, alpha);
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();

    if (
      this.camera.position.distanceTo(this.posGoal) < 0.015 &&
      this.controls.target.distanceTo(this.targetGoal) < 0.015
    ) {
      this.camera.position.copy(this.posGoal);
      this.controls.target.copy(this.targetGoal);
      this.transitioning = false;
    }
  }

  public getState(): CameraSnapshot {
    return {
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      target: [this.controls.target.x, this.controls.target.y, this.controls.target.z],
      fov: this.camera.fov,
      preset: this.activePreset,
    };
  }

  public applyState(st: CameraSnapshot): void {
    this.cancelTransition();
    this.mode = 'manual';
    this.camera.position.set(...st.position);
    this.controls.target.set(...st.target);
    this.camera.fov = st.fov;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }
}
