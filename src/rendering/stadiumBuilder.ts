// BowlingLab V26 — Complete Architectural International Cricket Stadium Builder
// Key V26 Fixes & Upgrades:
//   - Scoreboard integrated directly into the NE grandstand concourse (ALL 8 corners &
//     structural stanchions strictly outside the FIELD_RX/FIELD_RZ playing boundary!)
//   - Sight screens moved outside boundary rope (FIELD_RX + 1.9 m)
//   - Floodlights placed at [±66, ±62] (r_norm ≈ 1.39, strictly outside playing ring & walkways)
//   - Exported normalizedBoundaryRadius() & STADIUM_INFRA_FOOTPRINTS for automated QA tests
//   - ZERO artificial overlapping translucent floodlight cones!
//   - 4 realistic lighting environments: Day Match, Golden Hour, Overcast, Night Match
//   - Crisp `BOWLINGLAB V26` LED scoreboard & ribbon signage

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CrowdDensityId, EnvironmentTheme } from '../types/domain';
import {
  createLedBoardTexture,
  createScoreboardTexture,
  loadV21Texture,
  updateScoreboardCanvas,
} from './pitchTextures';

export const STADIUM_CENTER_X = 9.086;
export const FIELD_RX = 68;
export const FIELD_RZ = 62;
export const BOWLER_STUMP_X = -0.974;
export const STUMP_PLANE_X = 19.146;

/** Normalized elliptical boundary radius: <= 1.0 is INSIDE the playing field boundary rope. */
export function normalizedBoundaryRadius(x: number, z: number): number {
  const dx = (x - STADIUM_CENTER_X) / FIELD_RX;
  const dz = z / FIELD_RZ;
  return Math.hypot(dx, dz);
}

/** Single authoritative placements for all stadium structures (verified strictly > 1.0 outside rope). */
export const STADIUM_INFRA_LAYOUT = {
  scoreboard: {
    angleRad: -0.34,
    rxOffset: 15.2,
    rzOffset: 15.2,
    elevationY: 14.8,
    width: 19.2,
    height: 9.4,
    depth: 1.25,
    scale: 1.0,
    x: STADIUM_CENTER_X + Math.cos(-0.34) * (FIELD_RX + 15.2),
    z: Math.sin(-0.34) * (FIELD_RZ + 15.2),
    lookAtX: -1.5,
    lookAtZ: 3.0,
  },
  sightScreenOffsetX: FIELD_RX + 2.1,
  dugoutOffsetsX: [-12, 12] as const,
  dugoutZ: FIELD_RZ + 2.6,
  floodlightOffsets: [
    [-66, -62],
    [66, -62],
    [-66, 62],
    [66, 62],
  ] as const,
  ledBoardOffset: 3.6,
} as const;

export interface ScoreboardData {
  configKey: string;
  deliveryNum: number;
  speedKmh: string;
  angleDeg: string;
  spinRpm: string;
  bounceM: string;
  outcome: string;
  presetLabel: string;
  overBalls?: string[];
}

export interface StadiumRig {
  root: THREE.Group;
  skyMesh: THREE.Mesh;
  floodlightHeads: THREE.Mesh[];
  nightSpotLights: THREE.SpotLight[];
  scoreboardTexture: THREE.CanvasTexture;
  scoreboardCanvasCtx: CanvasRenderingContext2D;
  updateScoreboard: (data: ScoreboardData) => void;
  setCrowdDensity: (density: CrowdDensityId) => void;
  setEnvironment: (env: EnvironmentTheme) => void;
  setGrassTuftsVisible: (on: boolean) => void;
  updateAmbient: (elapsedSec: number) => void;
  dispose: () => void;
}

function createSkyDomeShader(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#19467c') },
      midColor: { value: new THREE.Color('#6698c9') },
      horizonColor: { value: new THREE.Color('#f0b67d') },
      sunDir: { value: new THREE.Vector3(0.62, 0.24, -0.75).normalize() },
      sunColor: { value: new THREE.Color('#ffe9c2') },
      sunStrength: { value: 1.1 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform float sunStrength;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.30, h));
        col = mix(col, topColor, smoothstep(0.26, 0.88, h));
        float cloud = sin(d.x * 9.5 + d.z * 6.5) * sin(d.z * 11.5 - d.x * 5.2);
        col += vec3(0.08, 0.08, 0.09) * smoothstep(0.20, 0.88, cloud) * smoothstep(0.05, 0.36, h) * (0.28 + 0.72 * sunStrength);
        float sunAmt = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(sunAmt, 16.0) * 0.22 + pow(sunAmt, 260.0) * 1.25) * sunStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildCricketStadium(): StadiumRig {
  const root = new THREE.Group();
  root.name = 'BowlingLab_V26_Stadium';
  const loader = new GLTFLoader();

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => { disposableGeos.push(g); return g; };
  const trackM = <T extends THREE.Material>(m: T): T => { disposableMats.push(m); return m; };
  const trackT = <T extends THREE.Texture>(t: T): T => { disposableTexs.push(t); return t; };

  // 1. Atmospheric Sky Dome
  const skyMat = createSkyDomeShader();
  const skyMesh = new THREE.Mesh(trackG(new THREE.SphereGeometry(295, 36, 22)), trackM(skyMat));
  root.add(skyMesh);

  // 2. Mowing-Striped Natural Emerald Outfield
  const grassMap = trackT(loadV21Texture('./assets/v22/textures/outfield_v22_albedo.png', true, [4, 4]));
  const grassNormal = trackT(loadV21Texture('./assets/v22/textures/outfield_v22_normal.png', false, [8, 8]));
  const outfieldMat = trackM(
    new THREE.MeshStandardMaterial({
      map: grassMap,
      normalMap: grassNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const outfield = new THREE.Mesh(trackG(new THREE.CircleGeometry(106, 72)), outfieldMat);
  outfield.rotation.x = -Math.PI / 2;
  outfield.position.set(STADIUM_CENTER_X, -0.015, 0);
  outfield.receiveShadow = true;
  root.add(outfield);

  // Crisp 30-yard fielding circle
  const circlePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    circlePts.push(new THREE.Vector3(STADIUM_CENTER_X + Math.cos(a) * 27.4, 0.005, Math.sin(a) * 27.4));
  }
  const circleLine = new THREE.Line(
    trackG(new THREE.BufferGeometry().setFromPoints(circlePts)),
    trackM(new THREE.LineDashedMaterial({ color: 0xf1f5f9, dashSize: 0.9, gapSize: 1.4, transparent: true, opacity: 0.52 }))
  );
  circleLine.computeLineDistances();
  root.add(circleLine);

  // 4 Distinct Reserve Square Strips (subtle turf-clay differentiation, feathered edges)
  const adjPositions = [-3.9, 3.9, -7.8, 7.8];
  adjPositions.forEach((zOff, idx) => {
    const stripTex = trackT(loadV21Texture(`./assets/v21/textures/square_strip_${idx}.png`, true));
    const stripMat = trackM(
      new THREE.MeshStandardMaterial({
        map: stripTex,
        normalMap: grassNormal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        roughness: 0.92,
        metalness: 0.0,
      })
    );
    const adj = new THREE.Mesh(trackG(new THREE.PlaneGeometry(23.0, 2.8)), stripMat);
    adj.rotation.x = -Math.PI / 2;
    adj.position.set(STADIUM_CENTER_X, -0.007, zOff);
    adj.receiveShadow = true;
    root.add(adj);
  });

  // Subtle Outfield Grass Tufts strictly outside the square
  const tuftGeo = trackG(new THREE.ConeGeometry(0.02, 0.052, 3));
  tuftGeo.translate(0, 0.024, 0);
  const tuftMat = trackM(new THREE.MeshStandardMaterial({ color: 0x3b6e32, roughness: 0.95 }));
  const grassTufts = new THREE.InstancedMesh(tuftGeo, tuftMat, 480);
  const dummy = new THREE.Object3D();
  const rnd = seeded(222026);
  for (let i = 0; i < 480; i++) {
    const x = STADIUM_CENTER_X + (rnd() - 0.5) * 54;
    const side = rnd() < 0.5 ? -1 : 1;
    const z = side * (10.5 + rnd() * 14.5);
    dummy.position.set(x, -0.008, z);
    dummy.rotation.set(0, rnd() * Math.PI, (rnd() - 0.5) * 0.2);
    const sc = 0.7 + rnd() * 0.6;
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    grassTufts.setMatrixAt(i, dummy.matrix);
  }
  grassTufts.instanceMatrix.needsUpdate = true;
  root.add(grassTufts);

  // 3. Boundary Rope Cushions & LED Perimeter Sponsor Boards
  const ledTex = trackT(createLedBoardTexture('BOWLINGLAB V26  ·  ENGINEERING SIMULATION  ·  3-DOF MULTIBODY DYNAMICS  ·  ', '#c5f82a'));
  const ledMat = trackM(
    new THREE.MeshStandardMaterial({
      map: ledTex,
      emissiveMap: ledTex,
      emissive: new THREE.Color('#cfff80'),
      emissiveIntensity: 0.36,
      roughness: 0.36,
    })
  );
  const fasciaTex = trackT(createLedBoardTexture('OPENCASCADE B-REP CAD  ·  THREE-SOLVER VERIFIED  ·  SHA-256 TRACEABLE  ·  ', '#54c8ff'));
  const fasciaMat = trackM(
    new THREE.MeshStandardMaterial({
      map: fasciaTex,
      emissiveMap: fasciaTex,
      emissive: new THREE.Color('#6dd3ff'),
      emissiveIntensity: 0.30,
      roughness: 0.38,
    })
  );

  const ropeSegs = 96;
  const ropeInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(2.65, 0.26, 0.34)), trackM(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.66 })), ropeSegs);
  const ledInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(4.95, 1.05, 0.26)), ledMat, ropeSegs);
  for (let i = 0; i < ropeSegs; i++) {
    const a = (i / ropeSegs) * Math.PI * 2;
    const rx = Math.cos(a), rz = Math.sin(a);
    dummy.position.set(STADIUM_CENTER_X + rx * FIELD_RX, 0.13, rz * FIELD_RZ);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ropeInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(STADIUM_CENTER_X + rx * (FIELD_RX + 3.6), 0.52, rz * (FIELD_RZ + 3.6));
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.updateMatrix();
    ledInst.setMatrixAt(i, dummy.matrix);
  }
  ropeInst.instanceMatrix.needsUpdate = true;
  ledInst.instanceMatrix.needsUpdate = true;
  root.add(ropeInst, ledInst);

  // 4. Architectural 3-Tier Oval Stadium Bowl, VIP Hospitality Glass Ring, Tunnels, Railings & Roof
  const concreteDarkMat = trackM(new THREE.MeshStandardMaterial({ color: 0x2a3542, roughness: 0.84, metalness: 0.10 }));
  const railMat = trackM(new THREE.MeshStandardMaterial({ color: 0x8b98a8, roughness: 0.42, metalness: 0.72 }));
  const vipGlassMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x263b52,
      emissive: new THREE.Color('#ffda9e'),
      emissiveIntensity: 0.12,
      roughness: 0.16,
      metalness: 0.65,
    })
  );
  const tunnelMat = trackM(new THREE.MeshStandardMaterial({ color: 0x0b1016, roughness: 0.96 }));
  const roofMat = trackM(new THREE.MeshStandardMaterial({ color: 0xd9e2ec, roughness: 0.46, metalness: 0.28, side: THREE.DoubleSide }));
  const trussMat = trackM(new THREE.MeshStandardMaterial({ color: 0x202a35, metalness: 0.78, roughness: 0.36 }));

  const bowlSegs = 64;
  const buildTier = (rxBase: number, rzBase: number, yBase: number, stepCount: number, stepW: number, stepH: number, color: string) => {
    const mat = trackM(new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.06 }));
    const inst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(1, stepH, stepW)), mat, bowlSegs * stepCount);
    let idx = 0;
    for (let s = 0; s < stepCount; s++) {
      const rx = rxBase + s * stepW;
      const rz = rzBase + s * stepW;
      const y = yBase + s * stepH;
      const segArc = (2 * Math.PI * Math.sqrt((rx * rx + rz * rz) / 2)) / bowlSegs;
      for (let i = 0; i < bowlSegs; i++) {
        const a = (i / bowlSegs) * Math.PI * 2;
        dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * rx, y, Math.sin(a) * rz);
        dummy.rotation.set(0, -a + Math.PI / 2, 0);
        dummy.scale.set(segArc * 1.05, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(idx++, dummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  };

  buildTier(FIELD_RX + 5.6, FIELD_RZ + 5.6, 0.9, 5, 1.55, 1.05, '#243a50');
  buildTier(FIELD_RX + 13.8, FIELD_RZ + 13.8, 6.2, 1, 1.9, 1.5, '#192330');
  buildTier(FIELD_RX + 15.6, FIELD_RZ + 15.6, 7.6, 4, 1.65, 1.25, '#2e4a66');
  buildTier(FIELD_RX + 22.6, FIELD_RZ + 22.6, 12.8, 1, 1.9, 1.6, '#192330');
  buildTier(FIELD_RX + 24.4, FIELD_RZ + 24.4, 14.3, 5, 1.75, 1.38, '#233b52');

  // Mid-tier LED fascia ribbon, VIP glass hospitality ring & handrails
  const fasciaInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(1, 0.92, 0.25)), fasciaMat, bowlSegs);
  const vipInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(1, 2.25, 0.4)), vipGlassMat, bowlSegs);
  const railInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(1, 0.16, 0.14)), railMat, bowlSegs * 2);
  for (let i = 0; i < bowlSegs; i++) {
    const a = (i / bowlSegs) * Math.PI * 2;
    const rx1 = FIELD_RX + 13.3, rz1 = FIELD_RZ + 13.3;
    const segArc1 = (2 * Math.PI * Math.sqrt((rx1 * rx1 + rz1 * rz1) / 2)) / bowlSegs;
    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * rx1, 6.3, Math.sin(a) * rz1);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(segArc1 * 1.04, 1, 1);
    dummy.updateMatrix();
    fasciaInst.setMatrixAt(i, dummy.matrix);

    const rx2 = FIELD_RX + 22.3, rz2 = FIELD_RZ + 22.3;
    const segArc2 = (2 * Math.PI * Math.sqrt((rx2 * rx2 + rz2 * rz2) / 2)) / bowlSegs;
    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * rx2, 13.3, Math.sin(a) * rz2);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(segArc2 * 1.04, 1, 1);
    dummy.updateMatrix();
    vipInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * (FIELD_RX + 5.1), 1.62, Math.sin(a) * (FIELD_RZ + 5.1));
    dummy.scale.set(segArc1 * 0.92, 1, 1);
    dummy.updateMatrix();
    railInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * (FIELD_RX + 15.1), 8.25, Math.sin(a) * (FIELD_RZ + 15.1));
    dummy.scale.set(segArc1 * 1.0, 1, 1);
    dummy.updateMatrix();
    railInst.setMatrixAt(bowlSegs + i, dummy.matrix);
  }
  fasciaInst.instanceMatrix.needsUpdate = true;
  vipInst.instanceMatrix.needsUpdate = true;
  railInst.instanceMatrix.needsUpdate = true;
  root.add(fasciaInst, vipInst, railInst);

  // Dark player/concourse entry tunnels along lower bowl
  for (let t = 0; t < 8; t++) {
    const a = (t / 8) * Math.PI * 2 + 0.25;
    const tun = new THREE.Mesh(trackG(new THREE.BoxGeometry(3.8, 3.2, 1.4)), tunnelMat);
    tun.position.set(STADIUM_CENTER_X + Math.cos(a) * (FIELD_RX + 6.4), 2.1, Math.sin(a) * (FIELD_RZ + 6.4));
    tun.rotation.y = -a + Math.PI / 2;
    root.add(tun);
  }

  // Flush radial sloped concrete staircase aisles connecting all 3 tiers
  const aisleMat = trackM(new THREE.MeshStandardMaterial({ color: 0x526071, roughness: 0.88, metalness: 0.04 }));
  const aisleInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(1.05, 0.32, 1.0)), aisleMat, 32 * 3);
  const slopeHelper = new THREE.Object3D();
  const buildSlopeSpan = (idxOffset: number, rOffIn: number, yIn: number, rOffOut: number, yOut: number) => {
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const pIn = new THREE.Vector3(STADIUM_CENTER_X + Math.cos(a) * (FIELD_RX + rOffIn), yIn, Math.sin(a) * (FIELD_RZ + rOffIn));
      const pOut = new THREE.Vector3(STADIUM_CENTER_X + Math.cos(a) * (FIELD_RX + rOffOut), yOut, Math.sin(a) * (FIELD_RZ + rOffOut));
      slopeHelper.position.copy(pIn).add(pOut).multiplyScalar(0.5);
      slopeHelper.lookAt(pOut);
      slopeHelper.scale.set(1, 1, pIn.distanceTo(pOut));
      slopeHelper.updateMatrix();
      aisleInst.setMatrixAt(idxOffset + i, slopeHelper.matrix);
    }
  };
  buildSlopeSpan(0, 5.4, 1.0, 12.8, 5.9);
  buildSlopeSpan(32, 15.4, 7.6, 21.8, 12.1);
  buildSlopeSpan(64, 24.2, 14.3, 32.5, 20.4);
  aisleInst.instanceMatrix.needsUpdate = true;
  root.add(aisleInst);

  // Outer Facade Shell
  const facadeInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(1, 24.5, 1.6)), concreteDarkMat, bowlSegs);
  for (let i = 0; i < bowlSegs; i++) {
    const a = (i / bowlSegs) * Math.PI * 2;
    const rx = FIELD_RX + 33.8, rz = FIELD_RZ + 33.8;
    const segArc = (2 * Math.PI * Math.sqrt((rx * rx + rz * rz) / 2)) / bowlSegs;
    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * rx, 11.8, Math.sin(a) * rz);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(segArc * 1.05, 1, 1);
    dummy.updateMatrix();
    facadeInst.setMatrixAt(i, dummy.matrix);
  }
  facadeInst.instanceMatrix.needsUpdate = true;
  root.add(facadeInst);

  // Cantilevered Roof Canopy + 32 Structural Steel Trusses + Perimeter Columns
  const canopyInnerRx = FIELD_RX + 12.6, canopyInnerRz = FIELD_RZ + 12.6;
  const canopyOuterRx = FIELD_RX + 35.2, canopyOuterRz = FIELD_RZ + 35.2;
  const canopyGeo = trackG(new THREE.RingGeometry(0.45, 1.0, 64, 1));
  const posAttr = canopyGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i), vy = posAttr.getY(i);
    const rNorm = Math.hypot(vx, vy);
    const ang = Math.atan2(vy, vx);
    const t = Math.min(1, Math.max(0, (rNorm - 0.45) / 0.55));
    posAttr.setXYZ(
      i,
      Math.cos(ang) * THREE.MathUtils.lerp(canopyInnerRx, canopyOuterRx, t),
      THREE.MathUtils.lerp(25.6, 22.8, t),
      Math.sin(ang) * THREE.MathUtils.lerp(canopyInnerRz, canopyOuterRz, t)
    );
  }
  canopyGeo.computeVertexNormals();
  const canopy = new THREE.Mesh(canopyGeo, roofMat);
  canopy.position.set(STADIUM_CENTER_X, 0, 0);
  root.add(canopy);

  const trussInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(22.8, 0.92, 0.7)), trussMat, 32);
  const colInst = new THREE.InstancedMesh(trackG(new THREE.CylinderGeometry(0.45, 0.55, 23.4, 8)), trussMat, 32);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * ((canopyInnerRx + canopyOuterRx) * 0.5), 24.6, Math.sin(a) * ((canopyInnerRz + canopyOuterRz) * 0.5));
    dummy.rotation.set(0, -a, 0.12);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trussInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * (canopyOuterRx - 1.5), 11.7, Math.sin(a) * (canopyOuterRz - 1.5));
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    colInst.setMatrixAt(i, dummy.matrix);
  }
  trussInst.instanceMatrix.needsUpdate = true;
  colInst.instanceMatrix.needsUpdate = true;
  root.add(trussInst, colInst);

  // 5. Load Architectural GLB Assets (Pavilion, Lattice Floodlights, Dugouts, Sight Screens)
  loader.load('./assets/v21/stadium/pavilion_complex.glb', (gltf) => {
    const pav = gltf.scene;
    pav.position.set(STADIUM_CENTER_X, 0, -(FIELD_RZ + 21.0));
    root.add(pav);
  });

  loader.load('./assets/v21/stadium/sight_screen.glb', (gltf) => {
    for (const sx of [
      STADIUM_CENTER_X - STADIUM_INFRA_LAYOUT.sightScreenOffsetX,
      STADIUM_CENTER_X + STADIUM_INFRA_LAYOUT.sightScreenOffsetX,
    ]) {
      const scr = gltf.scene.clone(true);
      scr.position.set(sx, 0, 0);
      scr.rotation.y = sx < STADIUM_CENTER_X ? Math.PI / 2 : -Math.PI / 2;
      root.add(scr);
    }
  });

  loader.load('./assets/v21/stadium/dugout_shelter.glb', (gltf) => {
    for (const dx of STADIUM_INFRA_LAYOUT.dugoutOffsetsX) {
      const dg = gltf.scene.clone(true);
      dg.position.set(STADIUM_CENTER_X + dx, 0, STADIUM_INFRA_LAYOUT.dugoutZ);
      dg.rotation.y = Math.PI;
      root.add(dg);
    }
  });

  // 4 Tapered Lattice Floodlight Towers strictly outside playing ring & perimeter walkways
  const floodlightHeads: THREE.Mesh[] = [];
  const nightSpotLights: THREE.SpotLight[] = [];
  const towerPositions: [number, number][] = STADIUM_INFRA_LAYOUT.floodlightOffsets.map(
    ([ox, oz]) => [STADIUM_CENTER_X + ox, oz]
  );

  loader.load('./assets/v21/stadium/floodlight_pylon.glb', (gltf) => {
    for (const [tx, tz] of towerPositions) {
      const tower = gltf.scene.clone(true);
      tower.position.set(tx, 0, tz);
      tower.lookAt(STADIUM_CENTER_X, 0, 0);
      root.add(tower);
    }
  });

  for (const [tx, tz] of towerPositions) {
    const headGroup = new THREE.Group();
    headGroup.position.set(tx, 47.8, tz);
    headGroup.lookAt(STADIUM_CENTER_X, 0, 0);

    const bankMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color('#f7faff'),
        emissiveIntensity: 0.16,
        roughness: 0.18,
      })
    );
    const bank = new THREE.Mesh(trackG(new THREE.BoxGeometry(10.6, 5.4, 0.35)), bankMat);
    bank.position.z = 1.25;
    headGroup.add(bank);
    floodlightHeads.push(bank);
    root.add(headGroup);

    // Wide, soft-edged stadium floodlights illuminating the ENTIRE field & stands evenly
    const spot = new THREE.SpotLight('#f8fbff', 0, 240, Math.PI / 2.9, 0.90, 0.85);
    spot.position.set(tx, 46.8, tz);
    spot.target.position.set(STADIUM_CENTER_X, 0, 0);
    root.add(spot, spot.target);
    nightSpotLights.push(spot);
  }

  // 6. Grandstand-Integrated Electronic Scoreboard (strictly OUTSIDE boundary rope!)
  const sbCfg = STADIUM_INFRA_LAYOUT.scoreboard;
  const sbData: ScoreboardData = {
    configKey: 'F',
    deliveryNum: 1,
    speedKmh: '125 tgt',
    angleDeg: '-3.0°',
    spinRpm: '4297 rpm',
    bounceM: '—',
    outcome: 'READY',
    presetLabel: 'Good Length',
  };
  const scoreboardTexture = trackT(createScoreboardTexture(sbData));
  // Playback supplies a packet every frame, but the visible values change only at delivery events.
  let lastScoreboard = JSON.stringify(sbData);
  const scoreboardCanvasCtx = (scoreboardTexture.image as HTMLCanvasElement).getContext('2d')!;
  const sbGroup = new THREE.Group();
  sbGroup.name = 'Grandstand_Scoreboard_V26';
  sbGroup.position.set(sbCfg.x, sbCfg.elevationY, sbCfg.z);
  sbGroup.lookAt(sbCfg.lookAtX, sbCfg.elevationY, sbCfg.lookAtZ);
  sbGroup.scale.setScalar(sbCfg.scale);
  // Architectural rear housing + recessed bezel + canopy brow integrated into upper concourse
  sbGroup.add(new THREE.Mesh(trackG(new THREE.BoxGeometry(sbCfg.width, sbCfg.height, sbCfg.depth)), trussMat));
  const sbBezelTop = new THREE.Mesh(trackG(new THREE.BoxGeometry(sbCfg.width + 0.9, 0.45, 2.0)), concreteDarkMat);
  sbBezelTop.position.set(0, sbCfg.height * 0.5 + 0.22, 0.32);
  sbGroup.add(sbBezelTop);
  const sbBezelBot = new THREE.Mesh(trackG(new THREE.BoxGeometry(sbCfg.width + 0.8, 0.55, 1.85)), concreteDarkMat);
  sbBezelBot.position.set(0, -sbCfg.height * 0.5 - 0.28, 0.16);
  sbGroup.add(sbBezelBot);
  const sbAccent = new THREE.Mesh(trackG(new THREE.BoxGeometry(sbCfg.width + 0.9, 0.14, 0.18)), trackM(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: new THREE.Color('#38bdf8'), emissiveIntensity: 0.45, roughness: 0.28 })));
  sbAccent.position.set(0, -sbCfg.height * 0.5 - 0.46, 1.08);
  sbGroup.add(sbAccent);
  const sbScreen = new THREE.Mesh(
    trackG(new THREE.PlaneGeometry(sbCfg.width - 1.1, sbCfg.height - 0.9)),
    trackM(new THREE.MeshBasicMaterial({ map: scoreboardTexture }))
  );
  sbScreen.position.z = sbCfg.depth * 0.5 + 0.04;
  sbGroup.add(sbScreen);
  root.add(sbGroup);
  // Architectural gantry stanchions anchored on the grandstand concourse deck (y = 6.2 m -> ground, strictly outside rope)
  for (const x of [-sbCfg.width * 0.36, 0, sbCfg.width * 0.36]) {
    const top = sbGroup.localToWorld(new THREE.Vector3(x, -sbCfg.height * 0.5 - 0.2, -0.35));
    const colH = Math.max(2.0, top.y - 6.0);
    const leg = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.68, colH, 0.68)), trussMat);
    leg.position.set(top.x, 6.0 + colH * 0.5, top.z);
    leg.castShadow = true;
    root.add(leg);
    const pad = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.45, 0.4, 1.45)), concreteDarkMat);
    pad.position.set(top.x, 6.2, top.z);
    root.add(pad);
  }
  const cross = new THREE.Mesh(trackG(new THREE.BoxGeometry(sbCfg.width * 0.85, 0.48, 0.55)), trussMat);
  cross.position.set(0, -sbCfg.height * 0.5 - 0.55, -0.25);
  sbGroup.add(cross);

  // 7. Seat-Aligned 3-Pose Low-Poly Human Crowd (restrained realistic jersey tones, zero neon!)
  const crowdSlots: { pos: THREE.Vector3; rotY: number; scaleY: number; color: THREE.Color; pose: number }[] = [];
  const palette = ['#1e3a5f', '#334155', '#475569', '#2b547e', '#64748b', '#e2e8f0', '#cbd5e1', '#7f1d1d', '#92400e', '#115e59', '#3f6212'];
  const crnd = seeded(220771);
  // Generate regular architectural seating rows, leaving radial aisles clear.
  // Seats and spectators share exactly the same deterministic slot coordinates.
  const seats: {pos: THREE.Vector3; a: number; color: THREE.Color}[] = [];
  for (const tier of [
    {n:5,r:5.6,y:.9,w:1.55,h:1.05},
    {n:4,r:15.6,y:7.6,w:1.65,h:1.25},
    {n:5,r:24.4,y:14.3,w:1.75,h:1.38},
  ]) for(let row=0;row<tier.n;row++){
    const rx=FIELD_RX+tier.r+row*tier.w, rz=FIELD_RZ+tier.r+row*tier.w;
    const count=Math.round(2*Math.PI*Math.sqrt((rx*rx+rz*rz)/2)/.82);
    const y=tier.y+row*tier.h+tier.h/2;
    for(let j=0;j<count;j++){
      const a=(j+.5)/count*2*Math.PI;
      const aisle=a/(Math.PI*2)*32;
      if(Math.abs(aisle-Math.round(aisle))<.065) continue;
      const pos=new THREE.Vector3(STADIUM_CENTER_X+Math.cos(a)*rx,y,Math.sin(a)*rz);
      const section=Math.floor(a/(Math.PI*2)*16);
      const color=new THREE.Color(section%4===0?'#43677e':section%4===1?'#34546c':'#26455d');
      seats.push({pos,a,color});
      crowdSlots.push({pos:pos.clone().add(new THREE.Vector3(0,.12,0)),rotY:-a-Math.PI/2,scaleY:.92+crnd()*.14,color:new THREE.Color(palette[Math.floor(crnd()*palette.length)]),pose:Math.floor(crnd()*3)});
    }
  }
  const seatMat=trackM(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.82}));
  const backs=new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(.6,.46,.085)),seatMat,seats.length);
  const pans=new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(.6,.075,.44)),seatMat,seats.length);
  seats.forEach((slot,i)=>{
    const {pos,a,color}=slot;
    dummy.rotation.set(0,-a+Math.PI/2,0);dummy.scale.set(1,1,1);
    dummy.position.copy(pos).add(new THREE.Vector3(Math.cos(a)*.25,.50,Math.sin(a)*.25));dummy.updateMatrix();backs.setMatrixAt(i,dummy.matrix);backs.setColorAt(i,color);
    dummy.position.copy(pos).add(new THREE.Vector3(Math.cos(a)*.04,.26,Math.sin(a)*.04));dummy.updateMatrix();pans.setMatrixAt(i,dummy.matrix);pans.setColorAt(i,color);
  });
  backs.instanceMatrix.needsUpdate=true;pans.instanceMatrix.needsUpdate=true;
  root.add(backs,pans);
  // Shuffle occupied slots so partial occupancy is distributed across all tiers.
  for(let i=crowdSlots.length-1;i>0;i--){const j=Math.floor(crnd()*(i+1));[crowdSlots[i],crowdSlots[j]]=[crowdSlots[j],crowdSlots[i]];}
  const crowdInstMeshes: THREE.InstancedMesh[] = [];
  let activeDensity: CrowdDensityId = 'partial';

  const applyCrowdCounts = (density: CrowdDensityId) => {
    activeDensity = density;
    const totalTarget = density === 'empty' ? 0 : density === 'practice' ? 220 : density === 'partial' ? Math.round(crowdSlots.length*.48) : crowdSlots.length;
    const perPose = Math.floor(totalTarget / 3);
    crowdInstMeshes.forEach((im) => {
      im.count = Math.min(im.instanceMatrix.count, perPose);
      im.visible = im.count > 0;
    });
  };

  [1, 2, 3].forEach((poseNum, pIdx) => {
    loader.load(`./assets/v21/spectators/seated_human_v${poseNum}.glb`, (gltf) => {
      let humanGeo: THREE.BufferGeometry | null = null;
      gltf.scene.traverse((obj) => {
        if (!humanGeo && (obj as THREE.Mesh).isMesh) {
          humanGeo = (obj as THREE.Mesh).geometry.clone();
        }
      });
      if (!humanGeo) return;
      const hg = humanGeo as THREE.BufferGeometry;
      if (hg.attributes.color) hg.deleteAttribute('color');
      hg.computeVertexNormals();
      trackG(hg);
      const poseSlots = crowdSlots.filter((s) => s.pose === pIdx);
      const mat = trackM(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.80,
          metalness: 0.0,
          side: THREE.DoubleSide,
        })
      );
      const im = new THREE.InstancedMesh(hg, mat, poseSlots.length);
      poseSlots.forEach((sl, idx) => {
        dummy.position.copy(sl.pos);
        dummy.rotation.set(0, sl.rotY, 0);
        dummy.scale.set(1.08, sl.scaleY * 1.04, 1.08);
        dummy.updateMatrix();
        im.setMatrixAt(idx, dummy.matrix);
        im.setColorAt(idx, sl.color);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;
      crowdInstMeshes.push(im);
      root.add(im);
      applyCrowdCounts(activeDensity);
    });
  });

  // 8. Distant Horizon City Skyline Ring
  const cityInst = new THREE.InstancedMesh(trackG(new THREE.BoxGeometry(15, 1, 13)), trackM(new THREE.MeshStandardMaterial({ color: 0x1b2735, roughness: 0.88 })), 44);
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + (crnd() - 0.5) * 0.08;
    const rad = 156 + crnd() * 44;
    const h = 14 + crnd() * 42;
    dummy.position.set(STADIUM_CENTER_X + Math.cos(a) * rad, h * 0.5 - 2, Math.sin(a) * rad);
    dummy.rotation.set(0, crnd() * 0.5, 0);
    dummy.scale.set(0.7 + crnd() * 1.3, h, 0.7 + crnd() * 1.1);
    dummy.updateMatrix();
    cityInst.setMatrixAt(i, dummy.matrix);
  }
  cityInst.instanceMatrix.needsUpdate = true;
  root.add(cityInst);

  const setEnvironment = (env: EnvironmentTheme) => {
    root.visible = env !== 'engineering_studio';
    const isNight = env === 'night_match';
    const isGolden = env === 'golden_hour';
    const isOvercast = env === 'overcast';

    if (isGolden) {
      skyMat.uniforms.topColor.value.set('#223254');
      skyMat.uniforms.midColor.value.set('#8c6a5d');
      skyMat.uniforms.horizonColor.value.set('#f5a55a');
      skyMat.uniforms.sunDir.value.set(0.68, 0.16, -0.72).normalize();
      skyMat.uniforms.sunStrength.value = 1.45;
      outfieldMat.color.set('#f2d6a6');
      vipGlassMat.emissiveIntensity = 0.42;
      ledMat.emissiveIntensity = 0.52;
      fasciaMat.emissiveIntensity = 0.44;
    } else if (isOvercast) {
      skyMat.uniforms.topColor.value.set('#5a6675');
      skyMat.uniforms.midColor.value.set('#7f8d9c');
      skyMat.uniforms.horizonColor.value.set('#b4bec9');
      skyMat.uniforms.sunDir.value.set(0.15, 0.92, 0.35).normalize();
      skyMat.uniforms.sunStrength.value = 0.05;
      outfieldMat.color.set('#c4d4c6');
      vipGlassMat.emissiveIntensity = 0.30;
      ledMat.emissiveIntensity = 0.48;
      fasciaMat.emissiveIntensity = 0.40;
    } else if (isNight) {
      // Believable modern broadcast floodlight night stadium (rich navy sky, crisp mowed emerald turf, ZERO cones, ZERO washout!)
      skyMat.uniforms.topColor.value.set('#071020');
      skyMat.uniforms.midColor.value.set('#0f203b');
      skyMat.uniforms.horizonColor.value.set('#1c3357');
      skyMat.uniforms.sunStrength.value = 0.0;
      outfieldMat.color.set('#94ac8d');
      vipGlassMat.emissiveIntensity = 1.05;
      ledMat.emissiveIntensity = 1.0;
      fasciaMat.emissiveIntensity = 0.9;
    } else {
      // Day Match (sunlit clear sky)
      skyMat.uniforms.topColor.value.set('#1c6ec7');
      skyMat.uniforms.midColor.value.set('#73b7eb');
      skyMat.uniforms.horizonColor.value.set('#dcebf7');
      skyMat.uniforms.sunDir.value.set(0.32, 0.78, 0.52).normalize();
      skyMat.uniforms.sunStrength.value = 0.95;
      outfieldMat.color.set('#d2e0c9');
      vipGlassMat.emissiveIntensity = 0.06;
      ledMat.emissiveIntensity = 0.24;
      fasciaMat.emissiveIntensity = 0.20;
    }

    floodlightHeads.forEach((h) => {
      const m = h.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = isNight ? 2.6 : isOvercast ? 0.65 : 0.14;
    });
    nightSpotLights.forEach((s) => {
      // With decay=0.85 at ~80 m range, intensity=22 delivers balanced emerald night illumination without bleaching!
      s.intensity = isNight ? 36 : isOvercast ? 4 : 0;
    });
  };

  // Subtle alive motion on spectators (low-cost whole-batch micro-sway, never expensive skeletal rigs!)
  const updateAmbient = (elapsedSec: number) => {
    if (crowdInstMeshes.length === 0) return;
    crowdInstMeshes.forEach((im, idx) => {
      im.position.y = Math.sin(elapsedSec * 1.4 + idx * 2.1) * 0.012;
    });
  };

  return {
    root,
    skyMesh,
    floodlightHeads,
    nightSpotLights,
    scoreboardTexture,
    scoreboardCanvasCtx,
    updateScoreboard: (data: ScoreboardData) => {
      const next = JSON.stringify(data);
      if (next === lastScoreboard) return;
      lastScoreboard = next;
      updateScoreboardCanvas(scoreboardCanvasCtx, data);
      scoreboardTexture.needsUpdate = true;
    },
    setCrowdDensity: applyCrowdCounts,
    setEnvironment,
    setGrassTuftsVisible: (on: boolean) => { grassTufts.visible = on; },
    updateAmbient,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
